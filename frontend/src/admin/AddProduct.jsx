import API_BASE_URL from '../api';
import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { FaArrowLeft, FaPlus, FaCloudUploadAlt, FaTimes } from "react-icons/fa";
import AdminSizeSelector from "../components/AdminSizeSelector";
import SimilarProductsEditor from "./SimilarProductsEditor";
import { compressImageFile } from "../utils/imageCompressor";
import "./AddProduct.css";

const AddProduct = () => {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: "",
    category: "",
    price: "",
    description: "",
    businessModel: "manufactured",
    materials: "",
    sizes: "XS, S, M, L, XL, XXL, XXXL, 4XL, 5XL",
    colors: "",
    stock: "",
    sizeStocks: {},
  });

  // Multi-image state: array of { file, preview }
  const [images, setImages] = useState([]);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameRef = useRef(null);
  const categoryRef = useRef(null);
  const priceRef = useRef(null);

  const adminEmail = "admin@gmail.com";
  const navigate = useNavigate();
  const isSareeCategory = form.category.trim().toLowerCase() === "saree";
  const selectedSizes = (Array.isArray(form.sizes) ? form.sizes : String(form.sizes || "").split(","))
    .map((size) => String(size).trim()).filter(Boolean);
  const updateSizes = (value) => {
    const sizes = (Array.isArray(value) ? value : String(value || "").split(","))
      .map((size) => String(size).trim()).filter(Boolean);
    setForm((current) => ({
      ...current,
      sizes: sizes.join(", "),
      sizeStocks: Object.fromEntries(sizes.map((size) => [size, current.sizeStocks?.[size] ?? ""])),
      stock: String(sizes.reduce((sum, size) => sum + (Number(current.sizeStocks?.[size]) || 0), 0)),
    }));
  };
  const updateSizeStock = (size, value) => setForm((current) => {
    const sizeStocks = { ...current.sizeStocks, [size]: value };
    return { ...current, sizeStocks, stock: String(selectedSizes.reduce((sum, itemSize) => sum + (Number(sizeStocks[itemSize]) || 0), 0)) };
  });

  useEffect(() => {
    fetch(`${API_BASE_URL}/categories`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCategories(data);
      });
  }, []);

  // Add multiple images, auto-compress, avoid duplicates by name+size
  const handleImagesChange = async (e) => {
    const rawFiles = Array.from(e.target.files);
    e.target.value = "";
    if (rawFiles.length === 0) return;

    // Auto-compress files in browser (resizes to max 1200px, converts to ~200KB JPEG)
    const processedFiles = await Promise.all(rawFiles.map((f) => compressImageFile(f)));

    const MAX_SIZE = 1 * 1024 * 1024; // 1MB limit
    const oversized = processedFiles.filter((f) => f.size > MAX_SIZE);
    if (oversized.length > 0) {
      alert("Please upload image under 1MB.");
      return;
    }

    const existing = new Set(images.map((i) => i.file.name + i.file.size));
    const slotsLeft = Math.max(0, 5 - images.length);
    const toAdd = processedFiles
      .filter((f) => !existing.has(f.name + f.size))
      .slice(0, slotsLeft)
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setImages((prev) => [...prev, ...toAdd]);
    if (errors.images) setErrors((prev) => ({ ...prev, images: null }));
  };

  const removeImage = (index) => {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleInputChange = (field, value) => {
    setForm({ ...form, [field]: value });
    if (errors[field]) setErrors({ ...errors, [field]: null });
  };

  const handleSubmit = async () => {
    const newErrors = {};
    if (!form.name || !form.name.trim()) newErrors.name = "Product title name is required.";
    if (!form.category) newErrors.category = "Boutique category is required.";
    if (!form.price) newErrors.price = "Listing price is required.";
    else if (Number(form.price) <= 0) newErrors.price = "Listing price must be greater than zero.";
    if (images.length === 0) newErrors.images = "At least one product showcase image is required.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.name && nameRef.current) nameRef.current.focus();
      else if (newErrors.category && categoryRef.current) categoryRef.current.focus();
      else if (newErrors.price && priceRef.current) priceRef.current.focus();
      else if (newErrors.images) alert("Please select at least one showcase image for the product.");
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const token = localStorage.getItem("token");
    const formData = new FormData();
    formData.append("name", form.name);
    formData.append("category", form.category);
    formData.append("price", form.price);
    formData.append("description", form.description);
    formData.append("businessModel", form.businessModel);
    formData.append("materials", form.materials);
    formData.append("sizes", form.sizes);     // may be empty string — that's fine
    formData.append("colors", form.colors);
    formData.append("stock", form.stock);
    formData.append("sizeStocks", JSON.stringify(form.sizeStocks));
    formData.append("email", adminEmail);

    // Append all selected images
    images.forEach(({ file }) => {
      formData.append("images", file);
    });
    let similarImageIndex = 0;
    const similarProductsData = similarProducts.map(({ file, preview, image, galleryFiles, galleryPreviews, ...fields }) => {
      const item = fields;
      if (file) {
        formData.append("similarProductImages", file);
        item.imageIndex = similarImageIndex++;
      } else if (image) item.image = image;
      if (galleryFiles?.length) {
        item.galleryImageIndexes = galleryFiles.map((galleryFile) => {
          const galleryIndex = formData.getAll("similarProductGalleryImages").length;
          formData.append("similarProductGalleryImages", galleryFile);
          return galleryIndex;
        });
      }
      return item;
    });
    formData.append("similarProducts", JSON.stringify(similarProductsData));

    try {
      const res = await fetch(`${API_BASE_URL}/admin/product`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: formData,
      });

      if (res.status === 413) {
        throw new Error("Please upload image under 1MB.");
      }

      const contentType = res.headers.get("content-type") || "";
      let data = {};
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        if (text.includes("413") || text.includes("Request Entity Too Large") || text.includes("<html")) {
          throw new Error("Please upload image under 1MB.");
        }
        data = { message: text };
      }
      if (!res.ok) {
        throw new Error(data.message || "Failed to save product.");
      }
      alert(data.message || "Product listed in Eve's Era catalogue successfully!");
      if (res.ok) navigate("/admin?tab=products");
    } catch (err) {
      console.error("Add Product Error:", err);
      alert(err.message || "Failed to save product.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="add-product-page animate-fade-in">
      <button className="back-btn" onClick={() => navigate(-1)}>
        <FaArrowLeft /> Return to Dashboard
      </button>

      <div className="form-card-container">
        <h2>List New Fashion Piece</h2>
        <p className="form-sub-header">Add premium boutique fashion pieces to Eves Era.</p>

        <div className="product-form-grid">
          {/* LEFT: Details */}
          <div className="form-details-column">
            <div className="input-group-field">
              <label>Business Model Segment</label>
              <select
                value={form.businessModel}
                onChange={(e) => setForm({ ...form, businessModel: e.target.value })}
                className="pink-admin-select"
              >
                <option value="manufactured">Eves Era</option>
              </select>
            </div>

            <div className="input-group-field">
              <label>Product Title Name <span className="required-asterisk">*</span></label>
              <input
                ref={nameRef}
                placeholder="e.g. Silk Wrap Maxi Dress"
                value={form.name}
                onChange={(e) => handleInputChange("name", e.target.value)}
                className={`pink-admin-input ${errors.name ? "input-error" : ""}`}
              />
              {errors.name && <span className="field-error-msg">{errors.name}</span>}
            </div>

            <div className="form-row-double">
              <div className="input-group-field">
                <label>Category <span className="required-asterisk">*</span></label>
                <select
                  ref={categoryRef}
                  value={form.category}
                  onChange={(e) => {
                    const category = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      category,
                      sizes: category.trim().toLowerCase() === "saree"
                        ? ""
                        : prev.sizes || "XS, S, M, L, XL, XXL, XXXL, 4XL, 5XL",
                    }));
                    if (errors.category) setErrors((prev) => ({ ...prev, category: null }));
                  }}
                  className={`pink-admin-select ${errors.category ? "input-error" : ""}`}
                >
                  <option value="">Select Boutique Category</option>
                  {categories.map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}
                </select>
                {errors.category && <span className="field-error-msg">{errors.category}</span>}
              </div>
              <div className="input-group-field">
                <label>Listing Price (₹) <span className="required-asterisk">*</span></label>
                <input
                  ref={priceRef}
                  type="number"
                  placeholder="e.g. 1850"
                  value={form.price}
                  onChange={(e) => handleInputChange("price", e.target.value)}
                  className={`pink-admin-input ${errors.price ? "input-error" : ""}`}
                />
                {errors.price && <span className="field-error-msg">{errors.price}</span>}
              </div>
            </div>



            {!isSareeCategory && <div className="input-group-field">
              <label>
                Available Sizes <span className="optional-label">(Click to toggle or use dropdown)</span>
              </label>
              <AdminSizeSelector
                value={form.sizes}
                onChange={updateSizes}
              />
            </div>}

            {!isSareeCategory && selectedSizes.length > 0 && (
              <div className="input-group-field size-stock-fields">
                <label>Size-wise Stock Quantity</label>
                <span className="optional-label">Enter the available quantity for each size.</span>
                {selectedSizes.map((size) => (
                  <div className="form-row-double" key={size}>
                    <label>{size} Stock Quantity</label>
                    <input className="pink-admin-input" type="number" min="0" step="1" placeholder="0" value={form.sizeStocks[size] ?? ""} onChange={(event) => updateSizeStock(size, event.target.value)} />
                  </div>
                ))}
              </div>
            )}

            <div className="form-row-double">
              <div className="input-group-field">
                <label>Colour</label>
                <input
                  placeholder="e.g. Blush Pink, Soft Rose"
                  value={form.colors}
                  onChange={(e) => handleInputChange("colors", e.target.value)}
                  className="pink-admin-input"
                />
                <span className="optional-label">Enter one or more colours, separated by commas.</span>
              </div>
              <div className="input-group-field">
                <label>Stock Quantity{!isSareeCategory && selectedSizes.length > 0 ? " (Total)" : ""}</label>
                <input type="number" min="0" step="1" placeholder="0" value={form.stock} onChange={(e) => handleInputChange("stock", e.target.value)} readOnly={!isSareeCategory && selectedSizes.length > 0} className="pink-admin-input" />
              </div>
            </div>

            {/* Material composition — only for manufactured */}
            {form.businessModel === "manufactured" && (
              <div className="input-group-field">
                <label>Material Composition</label>
                <input
                  placeholder="e.g. 80% Mulberry Silk, 20% Cotton"
                  value={form.materials}
                  onChange={(e) => setForm({ ...form, materials: e.target.value })}
                  className="pink-admin-input"
                />
              </div>
            )}



            <div className="input-group-field">
              <label>Description Details</label>
              <textarea
                placeholder="Outline product style, details, weave and material profile..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="pink-admin-textarea"
                rows={4}
              />
            </div>

            <label className="upload-header-lbl">
              Showcase Images <span className="optional-label">(up to 5)</span>
            </label>

            {/* Dropzone */}
            <div
              className={`dropzone-box multi-dropzone ${errors.images ? "input-error" : ""}`}
              onClick={() => document.getElementById("productImagesInput").click()}
            >
              <div className="dropzone-msg">
                <FaCloudUploadAlt className="upload-icon-form" />
                <span>Click to add images</span>
                <span className="file-desc-lbl">PNG, JPG — select multiple at once (Max 1MB per image)</span>
              </div>
            </div>
            {errors.images && <span className="field-error-msg" style={{ display: 'block', marginTop: '6px' }}>{errors.images}</span>}

            <input
              type="file"
              id="productImagesInput"
              hidden
              accept="image/*"
              multiple
              onChange={handleImagesChange}
            />

            {/* Thumbnails Grid */}
            {images.length > 0 && (
              <div className="multi-img-preview-grid">
                {images.map((img, idx) => (
                  <div key={idx} className="thumb-wrapper">
                    <img src={img.preview} alt={`preview-${idx}`} className="thumb-img" />
                    {idx === 0 && <span className="thumb-primary-badge">Main</span>}
                    <button
                      className="thumb-remove-btn"
                      onClick={() => removeImage(idx)}
                      title="Remove image"
                    >
                      <FaTimes />
                    </button>
                  </div>
                ))}
                {/* Add more tile if under 5 */}
                {images.length < 5 && (
                  <div
                    className="thumb-add-more"
                    onClick={() => document.getElementById("productImagesInput").click()}
                    title="Add more images"
                  >
                    <FaPlus />
                    <span>Add more</span>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* RIGHT: Multi-Image Upload */}
          <div className="form-upload-column">
            <SimilarProductsEditor entries={similarProducts} onChange={setSimilarProducts} categories={categories} />

            <button className="submit-form-btn" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Listing Fashion Piece..." : <><FaPlus /> List Fashion Piece</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddProduct;


