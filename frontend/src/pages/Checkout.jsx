import API_BASE_URL from '../api';
import React, { useState, useEffect, useRef } from 'react';
import { useCart } from "../context/CartContext";
import { ChevronLeft, Lock } from 'lucide-react';
import { useLocation, useNavigate } from "react-router-dom";
import './Checkout.css';

let razorpayScriptPromise;
const loadRazorpayCheckout = () => {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        razorpayScriptPromise = undefined;
        reject(new Error('Could not load Razorpay Checkout. Please try again.'));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
};

const Checkout = () => {
  const { cart, addToCart, removeFromCart } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user"));
  const [isOrderRecorded, setIsOrderRecorded] = useState(false);
  const buyNowSyncStarted = useRef(false);
  const buyNowItem = location.state?.buyNowItem;
  const hasBuyNowItem = buyNowItem && cart.some((item) =>
    String(item.productId || item._id || item.id) === String(buyNowItem.productId || buyNowItem._id || buyNowItem.id) &&
    String(item.supplierProductId || "") === String(buyNowItem.supplierProductId || "") &&
    String(item.size || "") === String(buyNowItem.size || "")
  );
  const checkoutCart = !isOrderRecorded && buyNowItem && !hasBuyNowItem ? [...cart, buyNowItem] : cart;

  // 🔒 Guard: redirect to login if not authenticated
  useEffect(() => {
    if (!user) {
      navigate("/auth", { state: { from: "/checkout", isLogin: false } });
    }
  }, []);

  useEffect(() => {
    if (!isOrderRecorded && buyNowItem && !hasBuyNowItem && !buyNowSyncStarted.current) {
      buyNowSyncStarted.current = true;
      addToCart(buyNowItem);
    }
  }, [addToCart, buyNowItem, hasBuyNowItem, isOrderRecorded]);

  // State for selection logic
  const [selectedShipping, setSelectedShipping] = useState('standard');
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [isPreparingOrder, setIsPreparingOrder] = useState(false);
  const [checkoutAlert, setCheckoutAlert] = useState('');
  const [liveStockByItem, setLiveStockByItem] = useState({});

  const getCartItemKey = (item) => `${item.productId || item.parentProductId || item._id || item.id}:${item.supplierProductId || ""}:${item.size || ""}`;

  useEffect(() => {
    let cancelled = false;
    const loadLiveStock = async () => {
      const results = await Promise.all(checkoutCart.map(async (item) => {
        const productId = item.parentProductId || item.productId || item._id || item.id;
        if (!productId) return [getCartItemKey(item), 0];
        try {
          const response = await fetch(`${API_BASE_URL}/products/${productId}`);
          if (!response.ok) return [getCartItemKey(item), 0];
          const product = await response.json();
          const current = item.supplierProductId
            ? product.similarProducts?.find((entry) => String(entry._id) === String(item.supplierProductId))
            : product;
          if (!current) return [getCartItemKey(item), 0];
          const sizes = (Array.isArray(current.sizes) ? current.sizes : String(current.sizes || "").split(","))
            .map((size) => String(size).trim()).filter(Boolean);
          const savedStocks = Array.isArray(current.sizeStocks) ? current.sizeStocks : [];
          const totalStock = Math.max(0, Math.floor(Number(current.stock ?? product.stock) || 0));
          const sizeStocks = savedStocks.length ? savedStocks : sizes.map((size, index) => ({
            size,
            stock: Math.floor(totalStock / sizes.length) + (index < totalStock % sizes.length ? 1 : 0),
          }));
          const sizeStock = sizeStocks.find((entry) => String(entry.size).toLowerCase() === String(item.size || "").toLowerCase());
          return [getCartItemKey(item), item.size ? Math.max(0, Number(sizeStock?.stock) || 0) : totalStock];
        } catch {
          return [getCartItemKey(item), 0];
        }
      }));
      if (!cancelled) setLiveStockByItem(Object.fromEntries(results));
    };
    if (checkoutCart.length) loadLiveStock();
    return () => { cancelled = true; };
  }, [checkoutCart]);

  const getLiveStock = (item) => liveStockByItem[getCartItemKey(item)] ?? Number(item.stock);
  const hasOutOfStockItems = checkoutCart.some((item) => getLiveStock(item) <= 0);

  // State for shipping information
  const [shippingInfo, setShippingInfo] = useState({
    firstName: '',
    lastName: '',
    email: user?.email || '',
    phone: '',
    address: ''
  });

  const handleShippingChange = (e) => {
    const { name, value } = e.target;
    setShippingInfo(prev => ({ ...prev, [name]: value }));
  };

  // Calculations
  const subtotal = checkoutCart.reduce((acc, item) => getLiveStock(item) > 0 ? acc + Number(item.price) * Number(item.qty) : acc, 0);
  const shippingCosts = { standard: 50 };
  const shippingCost = shippingCosts[selectedShipping];
  const total = subtotal + shippingCost;

  const handlePlaceOrder = async () => {
    if (isPreparingOrder || paymentReceived || (buyNowItem && !hasBuyNowItem)) return;
    if (!user?.email) {
      navigate("/auth", { state: { from: "/checkout", isLogin: true } });
      return;
    }
    if (!checkoutCart.length || hasOutOfStockItems) {
      setCheckoutAlert('Please update your cart before paying.');
      return;
    }
    if (!shippingInfo.firstName.trim() || !shippingInfo.address.trim() || !shippingInfo.phone.trim()) {
      setCheckoutAlert('Please fill in your name, phone number and address.');
      return;
    }

    setIsPreparingOrder(true);
    try {
      await loadRazorpayCheckout();
      const response = await fetch(`${API_BASE_URL}/create-razorpay-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: user.email,
          shippingInfo,
          shippingMethod: selectedShipping,
          items: checkoutCart.map(item => ({
            productId: item.parentProductId || item.productId || item._id || item.id,
            supplierProductId: item.supplierProductId || '',
            quantity: Number(item.qty),
            size: item.size || '',
          })),
        }),
      });
      const order = await response.json();
      if (!response.ok) throw new Error(order.message || 'Could not start payment.');

      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        order_id: order.order_id,
        name: "Eve's Era",
        prefill: { name: shippingInfo.firstName, email: user.email, contact: shippingInfo.phone },
        modal: { ondismiss: () => setIsPreparingOrder(false) },
        handler: async (payment) => {
          setPaymentReceived(true);
          try {
            const result = await fetch(`${API_BASE_URL}/verify-razorpay-payment`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payment),
            });
            const confirmation = await result.json();
            if (!result.ok) throw new Error(confirmation.message || 'Payment confirmation is pending. Please contact support before retrying.');
            setIsOrderRecorded(true);
            await Promise.all(checkoutCart.map(item =>
              removeFromCart(item.productId || item.parentProductId || item._id || item.id, item.supplierProductId || '', item.size || '')
            ));
            navigate('/order-success', { state: { orderIds: confirmation.orderIds } });
          } catch (err) {
            setCheckoutAlert(err.message || 'Payment confirmation is pending. Please contact support.');
          } finally {
            setIsPreparingOrder(false);
          }
        },
      });
      checkout.on('payment.failed', () => {
        setIsPreparingOrder(false);
        setCheckoutAlert('Payment failed. Please try again.');
      });
      checkout.open();
    } catch (err) {
      setIsPreparingOrder(false);
      setCheckoutAlert(err.message || 'Could not start payment.');
    }
  };

  return (
    <div className="checkout-page">
      <div className="checkout-container">

        {/* Navigation */}
        <div className="back-to-cart" onClick={() => navigate("/cart")}>
          <ChevronLeft size={18} /> Back to Cart
        </div>

        <h1 className="checkout-title">Secure Checkout</h1>

        <div className="checkout-grid">

          {/* LEFT COLUMN: FORMS */}
          <div className="checkout-main">

            {/* Step 1: Shipping Information */}
            <section className="checkout-card">
              <div className="step-header">
                <span className="step-num">1</span>
                <h3>Shipping Information</h3>
              </div>
              <div className="input-grid">
                <div className="field">
                  <label>First Name</label>
                  <input
                    type="text"
                    name="firstName"
                    value={shippingInfo.firstName}
                    onChange={handleShippingChange}
                    required
                  />
                </div>
                <div className="field">
                  <label>Last Name</label>
                  <input
                    type="text"
                    name="lastName"
                    value={shippingInfo.lastName}
                    onChange={handleShippingChange}
                  />
                </div>
                <div className="field full">
                  <label>Email Address</label>
                  <input
                    type="email"
                    name="email"
                    value={shippingInfo.email}
                    onChange={handleShippingChange}
                    required
                  />
                </div>
                <div className="field full">
                  <label>Street Address</label>
                  <input
                    type="text"
                    name="address"
                    value={shippingInfo.address}
                    onChange={handleShippingChange}
                    required
                  />
                </div>
                <div className="field full">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    name="phone"
                    value={shippingInfo.phone}
                    onChange={handleShippingChange}
                    required
                  />
                </div>
              </div>
            </section>

            {/* Step 2: Shipping Method */}
            <section className="checkout-card">
              <div className="step-header">
                <span className="step-num">2</span>
                <h3>Shipping Method</h3>
              </div>
              <div className="method-selection-container">
                <label className={`method-option ${selectedShipping === 'standard' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="shipping"
                    onChange={() => setSelectedShipping('standard')}
                    checked={selectedShipping === 'standard'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details">
                    <span className="method-title">Standard Shipping <span className="method-time">5-7 business days</span></span>
                  </div>
                  <span className="method-price">₹50.00</span>
                </label>

              </div>
            </section>

            {/* Step 3: Payment Method */}
            <section className="checkout-card">
              <div className="step-header">
                <span className="step-num">3</span>
                <h3>Payment Method</h3>
              </div>
              <p>Pay securely using Razorpay Checkout. Available payment methods appear in the payment window.</p>
            </section>
          </div>

          {/* RIGHT COLUMN: ORDER SUMMARY */}
          <aside className="checkout-sidebar">
            <div className="summary-card">
              <h3>Order Summary</h3>

              <div className="itemized-list">
                {checkoutCart.map(item => (
                  <div
                    key={item._id || `${item.productId || item.id || item.name}-${item.size || "default"}`}
                    className="summary-product"
                  >
                    {/* ✅ Robust Image Loading Logic */}
                    <img
                      src={(item.image || item.img || "").startsWith("/")
                        ? `${API_BASE_URL}${item.image || item.img}`
                        : (item.image || item.img || "https://via.placeholder.com/80")}
                      alt={item.name}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=200&q=80";
                      }}
                    />
                    <div className="sp-details">
                      <p className="sp-name">{item.name}</p>
                      {item.size && <p className="sp-size" style={{ fontSize: '11px', color: '#c48b9f', fontWeight: '600', margin: '2px 0' }}>Size: {item.size}</p>}
                      {getLiveStock(item) <= 0 && <p style={{ fontSize: '11px', color: '#c62828', fontWeight: '700', margin: '2px 0' }}>Out of stock</p>}
                      <p className="sp-qty">Qty: {item.qty}</p>
                      <p className="sp-price">₹{Number(item.price || 0).toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="summary-totals">
                <div className="total-row">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="total-row">
                  <span>Shipping</span>
                  <span className={shippingCost === 0 ? "free" : ""}>
                    {shippingCost === 0 ? "FREE" : `₹${shippingCost.toFixed(2)}`}
                  </span>
                </div>
                <hr />
                <div className="total-row final">
                  <span>Total</span>
                  <span>₹{total.toFixed(2)}</span>
                </div>
              </div>

              <button className="place-order-btn" onClick={handlePlaceOrder} disabled={isPreparingOrder || paymentReceived || Boolean(buyNowItem && !hasBuyNowItem)}>
                <Lock size={16} />
                {paymentReceived ? 'Payment received' : isPreparingOrder ? 'Preparing payment...' : buyNowItem && !hasBuyNowItem ? 'Adding item...' : 'Pay with Razorpay'}
              </button>
            </div>
          </aside>
        </div>
      </div>
      {checkoutAlert && (
        <div className="checkout-alert-backdrop" onClick={() => setCheckoutAlert('')}>
          <div
            className="checkout-alert-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="checkout-alert-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="checkout-alert-icon" aria-hidden="true">!</div>
            <h2 id="checkout-alert-title">Checkout update</h2>
            <p>{checkoutAlert}</p>
            <button type="button" onClick={() => setCheckoutAlert('')}>Got it</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Checkout;
