import API_BASE_URL from '../api';
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { Trash2, ChevronLeft } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import "./CartPage.css";

const CartPage = () => {
  const { cart, removeFromCart, updateQty } = useCart();
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user"));
  const [productsById, setProductsById] = useState({});
  const [stockCheckComplete, setStockCheckComplete] = useState(false);
  const productIds = [...new Set(cart.map((item) => item.parentProductId || item.productId || item._id || item.id).filter(Boolean))].join(",");

  useEffect(() => {
    if (!productIds) {
      setStockCheckComplete(true);
      return;
    }
    let cancelled = false;
    setStockCheckComplete(false);
    Promise.all(productIds.split(",").map(async (id) => {
      try {
        const response = await fetch(`${API_BASE_URL}/products/${id}`);
        if (!response.ok) return [id, null];
        const product = await response.json();
        return [id, product];
      } catch {
        return [id, null];
      }
    })).then((entries) => {
      if (!cancelled) {
        setProductsById((current) => ({ ...current, ...Object.fromEntries(entries.filter(([, product]) => product !== null)) }));
        setStockCheckComplete(true);
      }
    });
    return () => { cancelled = true; };
  }, [productIds]);

  const getItemStock = (item) => {
    const id = item.parentProductId || item.productId || item._id || item.id;
    const product = productsById[id];
    if (!product) return undefined;
    const supplierProduct = item.supplierProductId
      ? product.similarProducts?.find((entry) => String(entry._id) === String(item.supplierProductId))
      : product.similarProducts?.find((entry) =>
          String(entry.name || "").trim().toLowerCase() === String(item.name || "").trim().toLowerCase() &&
          Number(entry.price) === Number(item.unitPrice || item.price)
        );
    if (item.supplierProductId || supplierProduct) {
      if (!supplierProduct) return 0;
      const supplierSizes = Array.isArray(supplierProduct.sizes) ? supplierProduct.sizes : String(supplierProduct.sizes || "").split(",");
      const supplierSizeStocks = supplierProduct.sizeStocks?.length
        ? supplierProduct.sizeStocks
        : supplierSizes.map((size, index) => {
            const total = Math.max(0, Number(supplierProduct.stock) || 0);
            return { size: String(size).trim(), stock: Math.floor(total / supplierSizes.length) + (index < total % supplierSizes.length ? 1 : 0) };
          });
      const supplierSizeStock = supplierSizeStocks.find((entry) => String(entry.size).toLowerCase() === String(item.size || "").toLowerCase());
      if (supplierSizeStock) return Math.max(0, Number(supplierSizeStock.stock) || 0);
      if (item.size && (supplierProduct.sizeStocks || []).length > 0) return 0;
      const supplierStock = supplierProduct.stock;
      return supplierStock === "" || supplierStock == null
        ? Math.max(0, Number(product.stock) || 0)
        : Math.max(0, Number(supplierStock) || 0);
    }
    const sizes = Array.isArray(product.sizes) ? product.sizes : String(product.sizes || "").split(",");
    const sizeStocks = product.sizeStocks?.length
      ? product.sizeStocks
      : sizes.map((size, index) => {
          const total = Math.max(0, Number(product.stock) || 0);
          return { size: String(size).trim(), stock: Math.floor(total / sizes.length) + (index < total % sizes.length ? 1 : 0) };
        });
    const sizeStock = sizeStocks.find((entry) => String(entry.size).toLowerCase() === String(item.size || "").toLowerCase());
    if (sizeStock) return Math.max(0, Number(sizeStock.stock) || 0);
    if (item.size && (product.sizeStocks || []).length > 0) return 0;
    return Math.max(0, Number(product.stock) || 0);
  };

  const hasUnavailableItems = !stockCheckComplete || cart.some((item) => {
    const stock = getItemStock(item);
    return stock === undefined || stock === 0 || Number(item.qty) > stock;
  });

  const subtotal = cart.reduce(
    (acc, item) => acc + (Number(item.unitPrice || item.price) * Number(item.qty)),
    0
  );


  const total = subtotal;

  return (
    <div className="cart-page-wrapper">
      <Header />

      <div className={`container cart-container ${cart.length === 0 ? "is-empty" : ""}`}>
        {cart.length > 0 && (
          <>
            <div className="continue-link" onClick={() => navigate("/home")}>
              <ChevronLeft size={16} /> Continue Shopping
            </div>
            <h1 className="cart-title">
              Shopping Cart ({cart.length} items)
            </h1>
          </>
        )}

        {cart.length === 0 ? (
          <div className="empty-cart-card">
            <div className="cart-icon-wrapper">🛒</div>
            <h2 className="empty-title">Your bag is light as a feather!</h2>
            <p className="empty-subtitle">
              Fill it with things that make you smile.
            </p>
            <button
              className="classic-shop-btn"
              onClick={() => navigate("/home")}
            >
              Fill Your Bag
            </button>
          </div>
        ) : (
          <div className="cart-grid">
            {/* LEFT COLUMN */}
            <div className="cart-items-column">
              {cart.map((item) => {
                // ✅ IMAGE FIX (NO other file touched)
                // ✅ IMAGE FIX: Handle relative paths from backend
                let imageSrc = item.img || item.image || "https://via.placeholder.com/120";
                if (imageSrc.startsWith("/")) {
                  imageSrc = `${API_BASE_URL}${imageSrc}`;
                }
                const itemId = item.productId || item._id || item.id;
                const stock = getItemStock(item);
                const isOutOfStock = stock === 0;
                const exceedsStock = stock > 0 && Number(item.qty) > stock;

                return (
                  <div key={`${itemId}-${item.supplierProductId || "main"}-${item.size || "default"}`} className={`cart-product-card ${isOutOfStock ? "is-out-of-stock" : ""}`}>
                    <img
                      src={imageSrc}
                      alt={item.name}
                      className="product-img"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=200&q=80";
                      }}
                    />

                    <div className="product-details">
                      <div className="product-header">
                        <div>
                          <h3>{item.name}</h3>
                          {isOutOfStock && <span className="cart-stock-status out">Out of stock</span>}
                          {exceedsStock && <span className="cart-stock-status low">Only {stock} left — reduce quantity</span>}
                          {item.size && (
                            <span style={{ fontSize: '12px', color: '#c48b9f', fontWeight: '600', display: 'inline-block', marginTop: '2px' }}>
                              Size: {item.size}
                            </span>
                          )}
                        </div>
                        <button
                          className="delete-btn"
                          onClick={() => removeFromCart(item.productId, item.supplierProductId || "", item.size || "")}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>

                      <div className="product-footer">
                        <div className="qty-controls">
                          <button onClick={() => updateQty(item.productId, item.qty - 1, item.supplierProductId || "", item.size || "")} disabled={isOutOfStock}>
                            -
                          </button>
                          <span>{item.qty}</span>
                          <button onClick={() => updateQty(item.productId, item.qty + 1, item.supplierProductId || "", item.size || "")} disabled={!stockCheckComplete || stock === undefined || isOutOfStock || item.qty >= stock}>
                            +
                          </button>
                        </div>

                        <span className="current-price">
                          ₹{(Number(item.unitPrice || item.price) * Number(item.qty)).toFixed(2)}
                        </span>


                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* RIGHT COLUMN */}
            <div className="summary-column">
              <div className="summary-card">
                <h3>Order Summary</h3>

                <div className="summary-row">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>

                <hr />

                <div className="summary-row total">
                  <span>Total</span>
                  <span>₹{total.toFixed(2)}</span>
                </div>

                <button
                  className="checkout-full-btn"
                  disabled={hasUnavailableItems}
                  title={hasUnavailableItems ? "Update unavailable items before checkout" : "Proceed to checkout"}
                  onClick={() => {
                    if (!user) {
                      navigate("/auth", { state: { from: "/checkout", isLogin: false } });
                    } else {
                      navigate("/checkout");
                    }
                  }}
                >
                  Proceed to Checkout
                </button>
                {hasUnavailableItems && <p className="cart-stock-note">{stockCheckComplete ? "Remove out of stock items or adjust quantities to continue." : "Checking item availability..."}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default CartPage;



