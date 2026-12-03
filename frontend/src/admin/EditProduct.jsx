import API_BASE_URL from '../api';
import React, { useEffect, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft, FaCloudUploadAlt, FaTimes } from "react-icons/fa";
import AdminSizeSelector from "../components/AdminSizeSelector";
import SimilarProductsEditor from "./SimilarProductsEditor";
import { compressImageFile } from "../utils/imageCompressor";
import "./AddProduct.css"; // Reuse styling

const EditProduct = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: "",
    category: "",
    price: "",
    description: "",
    businessModel: "manufactured",
    materials: "",
    sizes: "",
    colors: "",
    stock: "",
    sizeStocks: {},
    supplierName: ""
  });
  const [images, setImages] = useState([]);
  const [currentImages, setCurrentImages] = useState([]);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const nameRef = useRef(null);
  const categoryRef = useRef(null);
  const priceRef = useRef(null);

  const adminEmail = "admin@gmail.com";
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
    const sizeStocks = Object.fromEntries(selectedSizes.map((itemSize) => [itemSize, itemSize === size ? value : (current.sizeStocks?.[itemSize] ?? "")]));
    return { ...current, sizeStocks, stock: String(selectedSizes.reduce((sum, itemSize) => sum + (Number(sizeStocks[itemSize]) || 0), 0)) };
  });

  useEffect(() => {
    // Fetch categories
    fetch(`${API_BASE_URL}/categories`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCategories(data);
        }
      });

    // Fetch product details
    fetch(`${API_BASE_URL}/products/${id}`)
      .then((res) => res.json())
      .then((data) => {
        let parsedSizes = [];
        if (Array.isArray(data.sizes)) {
          parsedSizes = data.sizes.flatMap(s => typeof s === "string" ? s.split(",") : s);
        } else if (typeof data.sizes === "string") {
          parsedSizes = data.sizes.split(",");
        }
        const cleanSizes = parsedSizes.map(s => String(s).trim()).filter(Boolean);
        const sizeStocks = Array.isArray(data.sizeStocks)
          ? Object.fromEntries(data.sizeStocks.map(({ size, stock }) => [size, Number(stock) > 0 ? String(stock) : ""]))
          : Object.fromEntries(Object.entries(data.sizeStocks || {}).map(([size, stock]) => [size, Number(stock) > 0 ? String(stock) : ""]));
        const legacyStock = Math.max(0, Math.floor(Number(data.stock) || 0));
        const migratedSizeStocks = Object.keys(sizeStocks).length === 0 && cleanSizes.length > 0 && legacyStock > 0
          ? Object.fromEntries(cleanSizes.map((size, index) => [size, String(Math.floor(legacyStock / cleanSizes.length) + (index < legacyStock % cleanSizes.length ? 1 : 0))]))
          : sizeStocks;

        setForm({
          name: data.name || "",
          category: data.category || "",
          price: data.price || "",
          description: data.description || "",
          businessModel: data.businessModel || "manufactured",
          materials: data.materials || "",
          sizes: String(data.category || "").trim().toLowerCase() === "saree"
            ? ""
            : cleanSizes.length > 0 ? cleanSizes.join(", ") : "S, M, L, XL, XXL",
          colors: Array.isArray(data.colors) ? data.colors.join(", ") : (data.colors || "Pink, Rose, Dusty Mauve"),
          stock: data.stock !== undefined ? String(data.stock) : "0",
          sizeStocks: migratedSizeStocks,
          supplierName: data.supplierName || ""
        });
        setCurrentImages(data.images || (data.image ? [data.image] : []));
        setSimilarProducts(Array.isArray(data.similarProducts) && data.similarProducts.length > 0
          ? data.similarProducts
          : (Array.isArray(data.similarImages) ? data.similarImages.map((image) => ({ image, name: "", price: "", category: "", description: "" })) : []));
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch product", err);
        setLoading(false);
      });
  }, [id]);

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
    const slotsLeft = Math.max(0, 5 - currentImages.length - images.length);
    const toAdd = processedFiles
      .filter((f) => !existing.has(f.name + f.size))
      .slice(0, slotsLeft)
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setImages((prev) => [...prev, ...toAdd]);
  };

  const removeImage = (index) => {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const removeCurrentImage = (imagePath) => {
    setCurrentImages((prev) => prev.filter((img) => img !== imagePath));
  };

  const handleSimilarProductsChange = async (nextProducts) => {
    setSimilarProducts(nextProducts);
    const formData = new FormData();
    let imageIndex = 0;
    const productEntries = nextProducts.map(({ file, preview, image, galleryFiles, galleryPreviews, ...fields }) => {
      const entry = { ...fields };
      if (file) {
        formData.append("similarProductImages", file);
        entry.imageIndex = imageIndex++;
      } else if (image) entry.image = image;
      if (galleryFiles?.length) {
        entry.galleryImageIndexes = galleryFiles.map((galleryFile) => {
          const galleryIndex = formData.getAll("similarProductGalleryImages").length;
          formData.append("similarProductGalleryImages", galleryFile);
          return galleryIndex;
        });
      }
      return entry;
    });
    formData.append("similarProducts", JSON.stringify(productEntries));

    try {
      const res = await fetch(`${API_BASE_URL}/admin/product/${id}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not save similar products.");
      nextProducts.forEach((entry) => (entry.galleryPreviews || []).forEach((previewUrl) => URL.revokeObjectURL(previewUrl)));
      setSimilarProducts(Array.isArray(data.similarProducts) ? data.similarProducts : nextProducts);
    } catch (err) {
      console.error("Save Similar Products Error:", err);
      alert(err.message || "Could not save similar products.");
    }
  };

  const handleInputChange = (field, value) => {
    setForm({ ...form, [field]: value });
    if (errors[field]) {
      setErrors({ ...errors, [field]: null });
    }
  };

  const handleSubmit = async () => {
    const newErrors = {};
    if (!form.name || !form.name.trim()) {
      newErrors.name = "Product title name is required.";
    }
    if (!form.category) {
      newErrors.category = "Boutique category is required.";
    }
    if (!form.price) {
      newErrors.price = "Listing price is required.";
    } else if (Number(form.price) <= 0) {
      newErrors.price = "Listing price must be greater than zero.";
    }

    if (currentImages.length === 0 && images.length === 0) {
      alert("Product must have at least one image. Please upload an image.");
      return;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      // Focus the first invalid input field
      if (newErrors.name && nameRef.current) {
        nameRef.current.focus();
      } else if (newErrors.category && categoryRef.current) {
        categoryRef.current.focus();
      } else if (newErrors.price && priceRef.current) {
        priceRef.current.focus();
      }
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
    formData.append("sizes", form.sizes);
    formData.append("colors", form.colors);
    formData.append("stock", form.stock);
    formData.append("sizeStocks", JSON.stringify(form.sizeStocks));
    formData.append("supplierName", form.supplierName);
    formData.append("email", adminEmail);
    
    // Retain all current/existing images that weren't removed
    formData.append("existingImages", JSON.stringify(currentImages));

    // Append all newly selected images with "images" field name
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
      const res = await fetch(`${API_BASE_URL}/admin/product/${id}`, {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`
        },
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

      if (res.ok) {
        alert("Product updated successfully!");
        navigate("/admin?tab=products");
      } else {
        alert(data.message || "Failed to update product");
      }
    } catch (err) {
      console.error("Update Product Error:", err);
      alert(err.message || "Failed to save product changes.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="add-product-page">
        <div className="loading-state" style={{ padding: '100px 0' }}>
          <div className="spinner-pink"></div>
          <p>Retrieving product details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="add-product-page animate-fade-in">
      <button className="back-btn" onClick={() => navigate(-1)}>
        <FaArrowLeft /> Return to Dashboard
      </button>

      <div className="form-card-container">
        <h2>Modify Listed Fashion Piece</h2>
        <p className="form-sub-header">Update specifications, pricing, inventory, and supplier logs.</p>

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
                <option value="resell">Eves Era</option>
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
                        : prev.sizes || "S, M, L, XL, XXL",
                    }));
                    if (errors.category) setErrors((prev) => ({ ...prev, category: null }));
                  }}
                  className={`pink-admin-select ${errors.category ? "input-error" : ""}`}
                >
                  <option value="">Select Boutique Category</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c.name}>{c.name}</option>
                  ))}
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
              <label>Available Sizes</label>
              <AdminSizeSelector
                value={form.sizes}
                onChange={updateSizes}
              />
            </div>}

            {!isSareeCategory && selectedSizes.length > 0 && (
              <div className="input-group-field size-stock-fields">
                <label>Size-wise Stock Quantity</label>
                <span className="optional-label">Enter the available quantity for each size.</span>
                {Object.keys(form.sizeStocks).length === 0 && Number(form.stock) > 0 && <span className="optional-label">This product has an existing total stock without size breakdown. Enter each size quantity to split it.</span>}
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
                <label>Colors (Comma-separated)</label>
                <input
                  placeholder="Blush Pink, Soft Rose"
                  value={form.colors}
                  onChange={(e) => setForm({ ...form, colors: e.target.value })}
                  className="pink-admin-input"
                />
              </div>
            </div>

            <div className="form-row-double">
              <div className="input-group-field">
                <label>Stock Quantity{!isSareeCategory && selectedSizes.length > 0 ? " (Total)" : ""}</label>
                <input
                  type="number"
                  placeholder="10"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  readOnly={!isSareeCategory && selectedSizes.length > 0}
                  className="pink-admin-input"
                />
              </div>

              {form.businessModel === "resell" ? (
                <div className="input-group-field">
                  <label>Supplier Vendor Name</label>
                  <input
                    placeholder="e.g. Bombay Curations"
                    value={form.supplierName}
                    onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                    className="pink-admin-input"
                  />
                </div>
              ) : (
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
            </div>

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

            <label className="upload-header-lbl">Showcase Images (Up to 5)</label>

            {currentImages.length > 0 && (
              <div className="images-grid">
                <p className="gallery-label">Current Images</p>
                {currentImages.map((imgPath, idx) => (
                  <div key={idx} className="image-thumbnail">
                    <img src={`${API_BASE_URL}${imgPath}`} alt={`Current product ${idx + 1}`} className="thumbnail-img" />
                    <button type="button" className="remove-image-btn" onClick={() => removeCurrentImage(imgPath)} title="Remove image">
                      <FaTimes />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {images.length > 0 && (
              <div className="images-grid">
                <p className="gallery-label">New Images to Upload</p>
                {images.map(({ preview }, idx) => (
                  <div key={preview} className="image-thumbnail">
                    <img src={preview} alt={`New product ${idx + 1}`} className="thumbnail-img" />
                    <button type="button" className="remove-image-btn" onClick={() => removeImage(idx)} title="Remove image">
                      <FaTimes />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {currentImages.length + images.length < 5 && (
              <div className="dropzone-box" onClick={() => document.getElementById("productImageFile").click()}>
                <div className="dropzone-msg">
                  <FaCloudUploadAlt className="upload-icon-form" />
                  <span>Click or drag image files here</span>
                  <span className="file-desc-lbl">PNG, JPG up to 1MB • Max 5 images total</span>
                </div>
              </div>
            )}

            <input
              type="file"
              id="productImageFile"
              hidden
              accept="image/*"
              multiple
              onChange={handleImagesChange}
            />

          </div>

          {/* RIGHT: Image Upload */}
          <div className="form-upload-column">
            <SimilarProductsEditor entries={similarProducts} onChange={handleSimilarProductsChange} categories={categories} />

            <button className="submit-form-btn" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Specifications Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditProduct;

