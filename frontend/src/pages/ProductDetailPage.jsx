import API_BASE_URL from '../api';
import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { FaStar, FaShoppingCart, FaArrowLeft, FaGem, FaLeaf } from "react-icons/fa";
import { useCart } from "../context/CartContext";
import { trackEvent } from "../utils/metaPixel";
import "./ProductDetailPage.css";

const ProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState("");

  const [quantity, setQuantity] = useState(1);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);
  const lastViewedProductId = useRef(null);

  // Review State
  const [reviews, setReviews] = useState([]);
  const [userRating, setUserRating] = useState(5);
  const [newComment, setNewComment] = useState("");
  const [uploadImages, setUploadImages] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // User info for reviews
  const user = JSON.parse(localStorage.getItem("user"));

  // Fetch product from API
  useEffect(() => {
    window.scrollTo(0, 0);
    setImageLoaded(false);
    fetch(`${API_BASE_URL}/products/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Product not found");
        return res.json();
      })
      .then((data) => {
        setProduct(data);
        const availableStock = Number(data.stock);
        if (Number.isFinite(availableStock)) {
          setQuantity((currentQuantity) => Math.min(currentQuantity, Math.max(1, availableStock)));
        }
        setSelectedImageIndex(0);
        let parsedSizes = [];
        if (Array.isArray(data.sizes)) {
          parsedSizes = data.sizes.flatMap(s => typeof s === "string" ? s.split(",") : s);
        } else if (typeof data.sizes === "string") {
          parsedSizes = data.sizes.split(",");
        }
        parsedSizes = parsedSizes
          .map(s => String(s).trim())
          .filter(Boolean)
          .filter(s => !["XS", "3XL", "FREE SIZE", "FREESIZE"].includes(s.toUpperCase()));

        if (parsedSizes.length > 0) {
          setSelectedSize(parsedSizes[0]);
        } else {
          setSelectedSize("");
        }
        // Color selection removed
        // No default color set

        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch product:", err);
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    if (!product || lastViewedProductId.current === id) return;

    lastViewedProductId.current = id;
    trackEvent("ViewContent", {
      content_name: product.name,
      content_ids: [String(product._id ?? id)],
      content_type: "product",
      value: Number(product.price),
      currency: "INR",
    });
  }, [id, product]);

  useEffect(() => {
    fetchReviews();
  }, [id]);

  const fetchReviews = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/reviews/${id}`);
      const data = await res.json();
      if (Array.isArray(data)) setReviews(data);
    } catch (err) {
      console.error("Failed to fetch reviews:", err);
    }
  };

  const handleImageChange = (e) => {
    setUploadImages(Array.from(e.target.files));
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      alert("Please login to leave a review");
      return;
    }

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append("productId", id);
    formData.append("userEmail", user.email);
    formData.append("userName", user.name);
    formData.append("rating", userRating);
    formData.append("comment", newComment);
    uploadImages.forEach((image) => {
      formData.append("images", image);
    });

    try {
      const res = await fetch(`${API_BASE_URL}/reviews`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        setNewComment("");
        setUserRating(5);
        setUploadImages([]);
        fetchReviews();
        fetch(`${API_BASE_URL}/products/${id}`)
          .then(res => res.json())
          .then(data => setProduct(data));
      }
    } catch (err) {
      console.error("Failed to submit review:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddToCart = () => {
    if (product && quantity <= Math.max(0, Number(product.stock ?? 0)) && Number(product.stock ?? 0) > 0) {
      addToCart({
        ...product,
        qty: quantity,
        size: selectedSize,

      });
      trackEvent("AddToCart", {
        content_name: product.name,
        content_ids: [String(product._id ?? id)],
        content_type: "product",
        value: Number(product.price) * quantity,
        currency: "INR",
      });
    }
  };

  const handleBuyNow = () => {
    if (product && quantity <= Math.max(0, Number(product.stock ?? 0)) && Number(product.stock ?? 0) > 0) {
      addToCart({
        ...product,
        qty: quantity,
        size: selectedSize,

      });
      navigate("/checkout");
    }
  };

  if (loading) {
    return (
      <div className="homepage">
        <Header />
        <div className="loading-state" style={{ padding: '120px 0' }}>
          <div className="spinner-pink"></div>
          <p>Revealing Eves Era design details...</p>
        </div>
        <Footer />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="homepage">
        <Header />
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <h3>Product is unavailable</h3>
          <p>The product you are looking for has sold out or is no longer listed.</p>
          <button className="reset-empty-btn" onClick={() => navigate("/home")}>Back to Shop</button>
        </div>
        <Footer />
      </div>
    );
  }

  const stockValue = Number(product.stock ?? 0);
  const availableStock = Number.isFinite(stockValue) ? Math.max(0, stockValue) : 0;
  const isOutOfStock = availableStock === 0;

  const isManufactured = product.businessModel === "manufactured";
  const rawSizes = Array.isArray(product.sizes)
    ? product.sizes.flatMap(s => typeof s === "string" ? s.split(",") : s)
    : (typeof product.sizes === "string" ? product.sizes.split(",") : []);
  const sizes = rawSizes
    .map(s => String(s).trim())
    .filter(Boolean)
    .filter(s => !["XS", "3XL", "FREE SIZE", "FREESIZE"].includes(s.toUpperCase()));
  const productImages = product.images && product.images.length > 0 ? product.images : (product.image ? [product.image] : []);
  const displayImage = productImages[selectedImageIndex] || product.image;
  const productCategory = Array.isArray(product.category)
    ? product.category[0]
    : product.category;
  const collectionReturnTo = location.state?.returnTo
    || (productCategory
      ? `/category/${encodeURIComponent(productCategory)}`
      : "/home#collections");

  return (
    <div className="product-detail-page animate-fade-in">
      <Header />

      <div className="container detail-container">
        {/* Custom luxury pink return path button */}
        <button className="back-btn" onClick={() => navigate(collectionReturnTo)}>
          <FaArrowLeft size={12} /> Return to collection
        </button>

        <div className="detail-grid">
          {/* Main Showcase Image with Gallery */}
          <div className="product-image-section">
            <div className={`detail-model-tag ${isManufactured ? "manufactured" : "resell"}`}>
              {isManufactured ? <FaGem /> : <FaLeaf />}
              <span>Eves Era</span>
            </div>
            {!imageLoaded && <div className="shimmer-placeholder" />}
            <img
              src={`${API_BASE_URL}${displayImage}`}
              alt={product.name}
              className="main-detail-img"
              onLoad={() => setImageLoaded(true)}
              style={{
                opacity: imageLoaded ? 1 : 0,
                transition: "opacity 0.35s ease-in-out",
              }}
              loading="eager"
              fetchPriority="high"
              onError={(e) => {
                setImageLoaded(true);
                e.target.src = "https://placehold.co/600x800/ffe6e6/ff66b2?text=Eve%27s+Era";
              }}
            />
            
            {/* Image Gallery Thumbnails */}
            {productImages.length > 1 && (
              <div className="image-gallery-thumbs">
                {productImages.map((img, idx) => (
                  <button
                    key={idx}
                    className={`thumb-btn ${selectedImageIndex === idx ? "active" : ""}`}
                    onClick={() => {
                      setImageLoaded(false);
                      setSelectedImageIndex(idx);
                    }}
                    title={`View image ${idx + 1}`}
                  >
                    <img
                      src={`${API_BASE_URL}${img}`}
                      alt={`Product ${idx + 1}`}
                      className="thumb-img"
                      onError={(e) => {
                        e.target.src = "https://placehold.co/600x800/ffe6e6/ff66b2?text=Eve%27s+Era";
                      }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Luxury Specifications Area */}
          <div className="product-info-section">
            <span className="detail-tag-category">{product.category || "Boutique"}</span>
            <h1 className="detail-title">{product.name}</h1>

            <div className="detail-rating">
              <div className="stars">
                {[...Array(5)].map((_, i) => (
                  <FaStar
                    key={i}
                    size={16}
                    color={i < Math.round(product.averageRating || 0) ? "#FFC107" : "#E2E8F0"}
                  />
                ))}
              </div>
              <span className="reviews">
                ({product.ratingCount || 0} reviews)
              </span>
            </div>

            <div className="detail-price-box">
              <span className="price-lbl">₹{product.price}</span>
              {isOutOfStock ? (
                <span className="stock-warning">Out of stock</span>
              ) : availableStock <= 3 ? (
                <span className="stock-warning">Only {availableStock} items remaining!</span>
              ) : null}
            </div>

            <p className="detail-description">
              {product.description || `Indulge in the pristine details of our luxury ${product.name.toLowerCase()}. Expertly selected to bring you the premium boutique feel that characterizes Eve's Era.`}
            </p>

            {/* Sizes picker */}
            {sizes.length > 0 && (
              <div className="selection-group">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span className="sel-title" style={{ margin: 0 }}>Select Size:</span>
                  {selectedSize && (
                    <span style={{ fontSize: '13px', color: '#c48b9f', fontWeight: '700' }}>
                      Selected: <strong>{selectedSize}</strong>
                    </span>
                  )}
                </div>
                <div className="size-options">
                  {sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`size-btn ${selectedSize === size ? "active" : ""}`}
                      onClick={() => setSelectedSize(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div className="selection-group">
              <span className="sel-title">Quantity:</span>
              <div className="quantity-control">
                <button type="button" className="qty-adj-btn" onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1}>-</button>
                <span className="qty-val">{quantity}</span>
                <button type="button" className="qty-adj-btn" onClick={() => setQuantity(Math.min(availableStock, quantity + 1))} disabled={quantity >= availableStock}>+</button>
              </div>
            </div>

            {/* CTA action buttons */}
            <div className="action-buttons">
              <button className="add-to-cart-outline" onClick={handleAddToCart} disabled={isOutOfStock}>
                <FaShoppingCart /> Add to Bag
              </button>
              <button className="buy-now-btn" onClick={handleBuyNow} disabled={isOutOfStock}>
                Buy Now
              </button>
            </div>

          </div>
        </div>

        {/* Manufacturing details segment */}
        {isManufactured && (
          <div className="manufacturing-details-block animate-fade-in">
            <div className="mfg-icon-box">🎀</div>
            <div className="mfg-content">
              <h3>Original Atelier Manufacturing</h3>
              <p>This item is designed and tailored directly by <strong>Eve's Era</strong>. We utilize 100% organic cottons, pure Mulberry silks, and ethically harvested wool. By manufacturing in-house, we eliminate retail markup and guarantee beautiful, sustainable tailoring.</p>
              <div className="specs-list-mini">
                <div className="spec-pill">🧵 Material: {product.materials || "Mulberry Silk & Organic Cotton"}</div>
                <div className="spec-pill">📍 Atelier: Eves Era Boutique Studio</div>
                <div className="spec-pill">🌱 Ecology: 100% Carbon Offset Production</div>
              </div>
            </div>
          </div>
        )}

        {/* Customer Reviews Section */}
        <div className="review-section">
          <h2>Customer Testimonials</h2>
          <div className="reviews-layout">
            {/* Review form */}
            <div className="review-form-card">
              <h3>Share Your Experience</h3>
              <form onSubmit={handleSubmitReview}>
                <div className="rating-input">
                  <label>Select Rating:</label>
                  <div className="star-selector">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <FaStar
                        key={star}
                        size={20}
                        className={star <= userRating ? "star-filled" : "star-empty"}
                        onClick={() => setUserRating(star)}
                      />
                    ))}
                  </div>
                </div>

                <div className="comment-input">
                  <label>Your Review:</label>
                  <textarea
                    placeholder="Describe size fit, material texture, and customer care..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    required
                  ></textarea>
                </div>

                <div className="image-input">
                  <label>Photos (Up to 5):</label>
                  <input type="file" multiple accept="image/*" onChange={handleImageChange} className="file-input-pink" />
                  <div className="image-previews">
                    {uploadImages.map((img, i) => (
                      <img
                        key={i}
                        src={URL.createObjectURL(img)}
                        alt="preview"
                        className="preview-thumb"
                      />
                    ))}
                  </div>
                </div>

                <button type="submit" className="submit-review-btn" disabled={isSubmitting}>
                  {isSubmitting ? "Posting..." : "Submit Review"}
                </button>
              </form>
            </div>

            {/* Reviews display list */}
            <div className="reviews-list">
              {reviews.length === 0 ? (
                <div className="empty-reviews-state">
                  <span className="no-rev-emoji">💬</span>
                  <p>No reviews yet. Be the first to tell others about this luxury fit!</p>
                </div>
              ) : (
                reviews.map((rev, index) => (
                  <div key={index} className="review-item animate-fade-in">
                    <div className="review-header">
                      <div className="user-info">
                        <strong>{rev.userName}</strong>
                        <span className="review-date">
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="review-rating">
                        {[...Array(5)].map((_, i) => (
                          <FaStar key={i} size={12} className={i < rev.rating ? "star-filled" : "star-empty"} />
                        ))}
                      </div>
                    </div>
                    <p className="review-comment">{rev.comment}</p>
                    {rev.images && rev.images.length > 0 && (
                      <div className="review-images">
                        {rev.images.map((img, i) => (
                          <img
                            key={i}
                            src={`${API_BASE_URL}${img}`}
                            alt="review detail"
                            onClick={() => window.open(`${API_BASE_URL}${img}`, "_blank")}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ProductDetailPage;
