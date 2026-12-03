import React, { useRef, useState } from "react";
import { FaCloudUploadAlt, FaChevronLeft, FaChevronRight, FaPlus, FaTimes } from "react-icons/fa";
import { compressImageFile } from "../utils/imageCompressor";
import API_BASE_URL from "../api";
import AdminSizeSelector from "../components/AdminSizeSelector";

const emptyDraft = () => ({ name: "", price: "", category: "", description: "", sizes: "", sizeStocks: {}, colors: "", stock: "", materials: "", image: "", file: null, preview: "" });

const SimilarProductsEditor = ({ entries, onChange, categories = [] }) => {
  const [draft, setDraft] = useState(emptyDraft());
  const [isAdding, setIsAdding] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedGalleryIndex, setSelectedGalleryIndex] = useState(0);
  const galleryInputRef = useRef(null);

  const closeEditor = (preservePreview = false) => {
    if (!preservePreview && draft.file && draft.preview) URL.revokeObjectURL(draft.preview);
    setDraft(emptyDraft());
    setEditingIndex(null);
    setIsAdding(false);
  };

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const compressed = await compressImageFile(file);
    if (draft.file && draft.preview) URL.revokeObjectURL(draft.preview);
    setDraft((prev) => ({ ...prev, file: compressed, image: "", preview: URL.createObjectURL(compressed) }));
  };

  const saveEntry = () => {
    if (!draft.image && !draft.file && editingIndex === null) return alert("Please upload a supplier product image.");
    if (!draft.name.trim()) return alert("Please enter the supplier product name.");
    if (!draft.category) return alert("Please select the supplier product category.");
    if (!draft.price || Number(draft.price) <= 0) return alert("Please enter a price greater than zero.");
    if (!draft.description.trim()) return alert("Please enter the supplier product description.");

    const next = [...entries];
    const selectedSizes = String(draft.sizes || "").split(",").map((size) => size.trim()).filter(Boolean);
    const hasSizeStockInput = Object.keys(draft.sizeStocks || {}).length > 0;
    const sizeStocks = hasSizeStockInput
      ? Object.fromEntries(selectedSizes.map((size) => [size, Math.max(0, Math.floor(Number(draft.sizeStocks?.[size]) || 0))]))
      : {};
    const totalStock = selectedSizes.length && hasSizeStockInput
      ? Object.values(sizeStocks).reduce((sum, stock) => sum + stock, 0)
      : draft.stock === "" ? "" : Number(draft.stock);
    const entry = { ...draft, sizeStocks, price: Number(draft.price), stock: totalStock };
    if (editingIndex === null) next.push(entry);
    else next[editingIndex] = entry;
    onChange(next);
    setSelectedIndex(editingIndex === null ? next.length - 1 : editingIndex);
    closeEditor(true);
  };

  const addGalleryImages = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    const entry = entries[selectedIndex];
    if (!entry || files.length === 0) return;

    const currentImageCount = 1 + (entry.images || []).length + (entry.galleryFiles || []).length;
    const remainingSlots = Math.max(0, 5 - currentImageCount);
    if (remainingSlots === 0) return alert("A supplier product can have up to 5 images.");

    const compressedFiles = await Promise.all(files.slice(0, remainingSlots).map(compressImageFile));

    const next = [...entries];
    const galleryPreviews = compressedFiles.map((file) => URL.createObjectURL(file));
    const currentGalleryCount = 1 + (entry.images || []).length + (entry.galleryPreviews || []).length;
    next[selectedIndex] = {
      ...entry,
      galleryFiles: [...(entry.galleryFiles || []), ...compressedFiles],
      galleryPreviews: [...(entry.galleryPreviews || []), ...galleryPreviews],
    };
    setSelectedGalleryIndex(currentGalleryCount + compressedFiles.length - 1);
    onChange(next);
  };

  const editEntry = (index) => {
    const entry = entries[index];
    const sizeStocks = Array.isArray(entry.sizeStocks)
      ? Object.fromEntries(entry.sizeStocks.map(({ size, stock }) => [size, Number(stock) > 0 ? String(stock) : ""]))
      : Object.fromEntries(Object.entries(entry.sizeStocks || {}).map(([size, stock]) => [size, Number(stock) > 0 ? String(stock) : ""]));
    const selectedSizes = String(entry.sizes || "").split(",").map((size) => size.trim()).filter(Boolean);
    const hasSizeBreakdown = Object.keys(sizeStocks).length > 0;
    const legacyStock = Math.max(0, Math.floor(Number(entry.stock) || 0));
    const migratedSizeStocks = !hasSizeBreakdown && selectedSizes.length > 0 && legacyStock > 0
      ? Object.fromEntries(selectedSizes.map((size, sizeIndex) => [size, String(Math.floor(legacyStock / selectedSizes.length) + (sizeIndex < legacyStock % selectedSizes.length ? 1 : 0))]))
      : sizeStocks;
    setDraft({ ...entry, sizeStocks: migratedSizeStocks, price: String(entry.price ?? ""), preview: entry.preview || (entry.image ? `${API_BASE_URL}${entry.image}` : "") });
    setEditingIndex(index);
    setIsAdding(true);
  };

  const removeEntry = (index) => {
    const entry = entries[index];
    if (entry?.file && entry.preview) URL.revokeObjectURL(entry.preview);
    (entry?.galleryPreviews || []).forEach((preview) => URL.revokeObjectURL(preview));
    const next = entries.filter((_, itemIndex) => itemIndex !== index);
    onChange(next);
    setSelectedIndex((current) => next.length === 0 ? null : current === index ? Math.min(index, next.length - 1) : current > index ? current - 1 : current);
    if (editingIndex === index) closeEditor();
    else if (editingIndex !== null && editingIndex > index) setEditingIndex(editingIndex - 1);
  };

  const selectedEntry = selectedIndex === null ? null : entries[selectedIndex];
  const getEntryImages = (entry) => [
    ...(entry.preview || entry.image ? [{ src: entry.preview || `${API_BASE_URL}${entry.image}`, type: "cover" }] : []),
    ...(entry.images || []).map((image, index) => ({ src: `${API_BASE_URL}${image}`, type: "saved", index })),
    ...(entry.galleryPreviews || []).map((src, index) => ({ src, type: "pending", index })),
  ];
  const selectedEntryImages = selectedEntry ? getEntryImages(selectedEntry) : [];
  const activeEntryImage = selectedEntryImages[Math.min(selectedGalleryIndex, selectedEntryImages.length - 1)]?.src || "";

  const removeSelectedGalleryImage = () => {
    if (!selectedEntry) return;
    const selectedImage = selectedEntryImages[selectedGalleryIndex];
    if (!selectedImage) return;

    const nextEntry = { ...selectedEntry };
    if (selectedImage.type === "cover") {
      if (selectedEntry.file && selectedEntry.preview) URL.revokeObjectURL(selectedEntry.preview);
      nextEntry.image = "";
      nextEntry.file = null;
      nextEntry.preview = "";
      setSelectedGalleryIndex(0);
    } else if (selectedImage.type === "saved") {
      nextEntry.images = selectedEntry.images.filter((_, index) => index !== selectedImage.index);
    } else {
      const preview = selectedEntry.galleryPreviews[selectedImage.index];
      URL.revokeObjectURL(preview);
      nextEntry.galleryPreviews = selectedEntry.galleryPreviews.filter((_, index) => index !== selectedImage.index);
      nextEntry.galleryFiles = selectedEntry.galleryFiles.filter((_, index) => index !== selectedImage.index);
    }

    const next = [...entries];
    next[selectedIndex] = nextEntry;
    const remainingImageCount = getEntryImages(nextEntry).length;
    setSelectedGalleryIndex(Math.max(0, Math.min(selectedGalleryIndex, remainingImageCount - 1)));
    onChange(next);
  };
  const isSareeCategory = String(draft.category || "").trim().toLowerCase() === "saree";

  return (
    <section className="similar-products-editor">
      <h3 className="similar-products-heading">Supplier Products</h3>

      {entries.length > 0 && (
        <div className="supplier-product-thumbnails" aria-label="Saved supplier products">
          {entries.map((entry, index) => (
            <button
              type="button"
              key={`${entry._id || entry.image || entry.name}-${index}`}
              className={`supplier-product-thumbnail ${selectedIndex === index ? "active" : ""}`}
              onClick={() => { closeEditor(); setSelectedIndex(index); setSelectedGalleryIndex(0); }}
              aria-label={`Show ${entry.name || "supplier product"} details`}
            >
              <img
                src={entry.preview || (entry.image ? `${API_BASE_URL}${entry.image}` : "https://placehold.co/76x88/fff5f6/c48b9f?text=No+image")}
                alt={entry.name || "Supplier product"}
              />
            </button>
          ))}
        </div>
      )}

      {selectedEntry && !isAdding && (
        <article className="supplier-product-detail-card">
          <div className="supplier-product-detail-gallery">
            {activeEntryImage ? (
              <img src={activeEntryImage} alt={`${selectedEntry.name || "Supplier product"} image ${selectedGalleryIndex + 1}`} />
            ) : <span className="supplier-product-no-image">No image</span>}
            {activeEntryImage && <button type="button" className="supplier-gallery-image-remove" aria-label="Remove selected supplier image" title="Remove image" onClick={removeSelectedGalleryImage}><FaTimes /></button>}
            {selectedEntryImages.length > 1 && (
              <>
                <button type="button" className="supplier-gallery-arrow previous" aria-label="Previous supplier image" onClick={() => setSelectedGalleryIndex((index) => (index - 1 + selectedEntryImages.length) % selectedEntryImages.length)}><FaChevronLeft /></button>
                <button type="button" className="supplier-gallery-arrow next" aria-label="Next supplier image" onClick={() => setSelectedGalleryIndex((index) => (index + 1) % selectedEntryImages.length)}><FaChevronRight /></button>
                <div className="supplier-gallery-dots" aria-label="Supplier product image slides">
                  {selectedEntryImages.map((_, index) => <button key={index} type="button" className={selectedGalleryIndex === index ? "active" : ""} aria-label={`Show supplier image ${index + 1}`} onClick={() => setSelectedGalleryIndex(index)} />)}
                </div>
              </>
            )}
          </div>
          <div className="supplier-product-detail-copy">
            <strong>{selectedEntry.name || "Supplier product"}</strong>
            <span>{selectedEntry.category}{selectedEntry.price ? ` · ₹${Number(selectedEntry.price).toLocaleString("en-IN")}` : ""}</span>
            {selectedEntry.materials && <span>Material: {selectedEntry.materials}</span>}
            {selectedEntry.description && <p>{selectedEntry.description}</p>}
            {(selectedEntry.sizes || selectedEntry.colors || selectedEntry.stock !== undefined) && (
              <span>{[selectedEntry.sizes && `Sizes: ${selectedEntry.sizes}`, selectedEntry.colors && `Colour: ${selectedEntry.colors}`, selectedEntry.stock !== undefined && selectedEntry.stock !== "" && `Total stock: ${selectedEntry.stock}`].filter(Boolean).join(" · ")}</span>
            )}
            {Array.isArray(selectedEntry.sizeStocks) && selectedEntry.sizeStocks.length > 0 && <span>{selectedEntry.sizeStocks.map(({ size, stock }) => `${size}: ${stock}`).join(" · ")}</span>}
            {!Array.isArray(selectedEntry.sizeStocks) && Object.keys(selectedEntry.sizeStocks || {}).length > 0 && <span>{Object.entries(selectedEntry.sizeStocks).map(([size, stock]) => `${size}: ${stock}`).join(" · ")}</span>}
            <div className="supplier-product-actions">
              <button type="button" onClick={() => editEntry(selectedIndex)}>Edit</button>
              <button type="button" onClick={() => galleryInputRef.current?.click()}><FaCloudUploadAlt /> Add Image</button>
              <button type="button" onClick={() => removeEntry(selectedIndex)}>Remove</button>
            </div>
          </div>
          <input ref={galleryInputRef} type="file" accept="image/*" multiple hidden onChange={addGalleryImages} />
        </article>
      )}

      {isAdding ? (
        <div className="supplier-product-form">
          <h4>{editingIndex === null ? "Add Supplier Product" : "Edit Supplier Product"}</h4>
          <input type="file" accept="image/*" hidden id="supplierProductSingleImage" onChange={chooseImage} />
          {!draft.preview ? (
            <button type="button" className="supplier-product-image-picker" onClick={() => document.getElementById("supplierProductSingleImage").click()}>
              <FaCloudUploadAlt /> <span>Click to add one image</span>
            </button>
          ) : (
              <div className="supplier-product-image-preview">
                <button type="button" className="supplier-product-image-picker has-image" onClick={() => document.getElementById("supplierProductSingleImage").click()}>
                  <img src={draft.preview} alt="Supplier product preview" />
                  <span>Change image</span>
                </button>
                <button
                  type="button"
                  className="supplier-product-image-remove"
                  aria-label="Remove supplier product image"
                  title="Remove image"
                  onClick={() => {
                    if (draft.file && draft.preview) URL.revokeObjectURL(draft.preview);
                    setDraft((current) => ({ ...current, file: null, image: "", preview: "" }));
                  }}
                >
                  <FaTimes />
                </button>
              </div>
          )}
          <div className="similar-product-fields">
                <input className="pink-admin-input" placeholder="Product name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <div className="similar-product-fields-row">
                  <select className="pink-admin-select" value={draft.category} onChange={(e) => {
                    const category = e.target.value;
                    setDraft((current) => ({ ...current, category, sizes: category.trim().toLowerCase() === "saree" ? "" : current.sizes }));
                  }}>
                    <option value="">Select category</option>
                    {categories.map((category) => <option key={category._id || category.name} value={category.name}>{category.name}</option>)}
                  </select>
                  <input className="pink-admin-input" type="number" min="0" placeholder="Price (₹)" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
                </div>
                {!isSareeCategory && (
                  <div className="input-group-field">
                    <AdminSizeSelector
                      value={draft.sizes || ""}
                      onChange={(sizes) => {
                        const selectedSizes = String(sizes || "").split(",").map((size) => size.trim()).filter(Boolean);
                        setDraft((current) => ({
                          ...current,
                          sizes,
                          sizeStocks: Object.fromEntries(selectedSizes.map((size) => [size, current.sizeStocks?.[size] ?? ""])),
                          stock: String(selectedSizes.reduce((sum, size) => sum + (Number(current.sizeStocks?.[size]) || 0), 0)),
                        }));
                      }}
                    />
                  </div>
                )}
                {!isSareeCategory && String(draft.sizes || "").split(",").map((size) => size.trim()).filter(Boolean).length > 0 && (
                  <div className="input-group-field">
                    <label>Size-wise Stock Quantity</label>
                    <span className="optional-label">Enter the available quantity for each size.</span>
                    {editingIndex !== null && Object.keys(draft.sizeStocks || {}).length === 0 && Number(draft.stock) > 0 && <span className="optional-label">This supplier product has an existing total stock without size breakdown. Enter each size quantity to split it.</span>}
                    {String(draft.sizes || "").split(",").map((size) => size.trim()).filter(Boolean).map((size) => (
                      <div className="similar-product-fields-row" key={size}>
                        <label>{size} Stock Quantity</label>
                        <input className="pink-admin-input" type="number" min="0" step="1" placeholder="0" value={draft.sizeStocks?.[size] ?? ""} onChange={(event) => setDraft((current) => {
                          const selectedSizes = String(current.sizes || "").split(",").map((itemSize) => itemSize.trim()).filter(Boolean);
                          const sizeStocks = Object.fromEntries(selectedSizes.map((itemSize) => [itemSize, itemSize === size ? event.target.value : (current.sizeStocks?.[itemSize] ?? "")]));
                          return { ...current, sizeStocks, stock: String(selectedSizes.reduce((sum, itemSize) => sum + (Number(sizeStocks[itemSize]) || 0), 0)) };
                        })} />
                      </div>
                    ))}
                  </div>
                )}
                <div className="similar-product-fields-row">
                  <input className="pink-admin-input" placeholder="Colour" value={draft.colors || ""} onChange={(e) => setDraft({ ...draft, colors: e.target.value })} />
                  <input className="pink-admin-input" type="number" min="0" step="1" placeholder="Total stock" value={draft.stock ?? ""} readOnly={!isSareeCategory && String(draft.sizes || "").trim()} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} />
                </div>
                <input className="pink-admin-input" placeholder="Material composition" value={draft.materials || ""} onChange={(e) => setDraft({ ...draft, materials: e.target.value })} />
                <textarea className="pink-admin-textarea" rows={3} placeholder="Product description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </div>
          <div className="supplier-product-form-actions">
            {(draft.preview || editingIndex !== null) && <button type="button" className="submit-form-btn" onClick={saveEntry}>{editingIndex === null ? "Save Supplier Product" : "Update Supplier Product"}</button>}
            <button type="button" className="supplier-product-cancel" onClick={closeEditor}><FaTimes /> Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="add-supplier-product-btn" onClick={() => { setDraft(emptyDraft()); setIsAdding(true); }}>
          <FaPlus /> Add Supplier Products
        </button>
      )}
    </section>
  );
};

export default SimilarProductsEditor;
