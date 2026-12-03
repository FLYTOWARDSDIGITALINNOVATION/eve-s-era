import API_BASE_URL from '../api';
import React, { useState, useEffect, useRef } from 'react';
import { useCart } from "../context/CartContext";
import { ChevronLeft, Lock } from 'lucide-react';
import { useLocation, useNavigate } from "react-router-dom";
import './Checkout.css';

const Checkout = () => {
  const { cart, addToCart } = useCart();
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
  const [selectedPayment, setSelectedPayment] = useState('card');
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

  // Customer Care number from the site's footer, in WhatsApp international format.
  const whatsappNumber = '916374226455';

  const getWhatsAppOrderMessage = (imageUrls = []) => {
    const items = checkoutCart.map(item =>
      `• ${item.name}${item.size ? ` (Size: ${item.size})` : ''} × ${item.qty} — ₹${(item.price * item.qty).toFixed(2)}`
    ).join('\n');
    const message = [
      ...imageUrls.filter(Boolean),
      ...(imageUrls.some(Boolean) ? [''] : []),
      "Hello Eve's Era, I'd like to place this order:",
      '',
      `Name: ${shippingInfo.firstName} ${shippingInfo.lastName}`.trim(),
      `Email: ${shippingInfo.email || 'Not provided'}`,
      `Phone: ${shippingInfo.phone}`,
      `Address: ${shippingInfo.address}`,
      '',
      'Items:',
      items,
      '',
      `Shipping: ${selectedShipping} (₹${shippingCost.toFixed(2)})`,
      `Payment: ${selectedPayment}`,
      `Total: ₹${total.toFixed(2)}`
    ].join('\n');
    return message;
  };

  const handlePlaceOrder = async () => {
    if (isPreparingOrder) return;
    if (buyNowItem && !hasBuyNowItem) return;
    if (!user) {
      navigate("/auth", { state: { from: "/checkout", isLogin: false } });
      return;
    }

    if (!checkoutCart.length) {
      setCheckoutAlert('Your cart is empty. Add an item before placing your order.');
      return;
    }
    if (hasOutOfStockItems) {
      setCheckoutAlert('Remove out of stock items from your cart before placing the order.');
      return;
    }
    if (!user?.email) {
      setCheckoutAlert('Please sign in again before placing your order.');
      navigate("/auth", { state: { from: "/checkout", isLogin: true } });
      return;
    }
    if (!shippingInfo.firstName.trim() || !shippingInfo.address.trim() || !shippingInfo.phone.trim()) {
      alert("Please fill in your name, phone number and address");
      return;
    }

    setIsPreparingOrder(true);
    try {
      const orderResponse = await fetch(`${API_BASE_URL}/orders/whatsapp-checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: user.email.trim(),
          shippingInfo,
          shippingMethod: selectedShipping,
          paymentMethod: selectedPayment,
          items: checkoutCart.map(item => ({
            productId: item.productId || item._id || item.id,
            quantity: Number(item.qty),
            size: item.size || '',
            supplierProductId: item.supplierProductId || '',
            name: item.name || '',
            price: Number(item.unitPrice || item.price),
            image: item.img || item.image || '',
          })),
        }),
      });
      const orderResult = await orderResponse.json().catch(() => ({}));
      if (!orderResponse.ok) {
        throw new Error(orderResult.message || 'Could not place the order. Please try again.');
      }
      setIsOrderRecorded(true);

      const imageUrls = await Promise.all(checkoutCart.map(async item => {
        const id = item.productId || item._id || item.id;
        let image = '';
        try {
          if (id) {
            const response = await fetch(`${API_BASE_URL}/products/${id}`);
            if (response.ok) {
              const product = await response.json();
              image = product.image || product.images?.[0] || '';
            }
          }
          image ||= item.image || item.img || '';
        } catch {
          image = item.image || item.img || '';
        }
        if (!image) return '';
        if (image.startsWith('http')) return image;
        const publicApiBase = /localhost|127\.0\.0\.1/.test(API_BASE_URL)
          ? 'https://eveseraclothing.com/api'
          : API_BASE_URL;
        return `${publicApiBase}${image.startsWith('/') ? image : `/${image}`}`;
      }));

      const message = getWhatsAppOrderMessage(imageUrls);
      // Stock is decremented and the order recorded before opening WhatsApp.
      const encodedMessage = encodeURIComponent(message);
      const whatsappUrl = `whatsapp://send?phone=${whatsappNumber}&text=${encodedMessage}`;
      window.location.assign(whatsappUrl);
    } catch (err) {
      setCheckoutAlert(err.message || 'Could not place the order. Please try again.');
      setIsPreparingOrder(false);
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
              <div className="payment-selection-container">

                {/* 1. Credit Card */}
                <label className={`method-option ${selectedPayment === 'card' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    onChange={() => setSelectedPayment('card')}
                    checked={selectedPayment === 'card'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details"><span className="method-title">Credit / Debit Card</span></div>
                  <div className="card-icons">
                    <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" />
                    <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" />
                  </div>
                </label>

                {selectedPayment === 'card' && (
                  <div className="payment-form">
                    <div className="field full">
                      <label>Card Number</label>
                      <input type="text" placeholder="1234 5678 9012 3456" />
                    </div>
                    <div className="input-grid">
                      <div className="field">
                        <label>Expiry Date</label>
                        <input type="text" placeholder="MM/YY" />
                      </div>
                      <div className="field">
                        <label>CVV</label>
                        <input type="text" placeholder="123" />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Google Pay */}
                <label className={`method-option ${selectedPayment === 'gpay' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    onChange={() => setSelectedPayment('gpay')}
                    checked={selectedPayment === 'gpay'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details"><span className="method-title">Google Pay (UPI)</span></div>
                  <div className="card-icons">
                    <img src="https://upload.wikimedia.org/wikipedia/commons/f/f2/Google_Pay_Logo.svg" alt="GPay" style={{ height: '16px' }} />
                  </div>
                </label>

                {/* 3. Apple Pay */}
                <label className={`method-option ${selectedPayment === 'apple' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    onChange={() => setSelectedPayment('apple')}
                    checked={selectedPayment === 'apple'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details"><span className="method-title">Apple Pay</span></div>
                  <div className="card-icons">
                    <img src="https://upload.wikimedia.org/wikipedia/commons/b/b0/Apple_Pay_logo.svg" alt="Apple Pay" style={{ height: '18px' }} />
                  </div>
                </label>

                {/* 4. PayPal */}
                <label className={`method-option ${selectedPayment === 'paypal' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    onChange={() => setSelectedPayment('paypal')}
                    checked={selectedPayment === 'paypal'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details"><span className="method-title">PayPal</span></div>
                </label>

                {/* 5. Cash on Delivery */}
                <label className={`method-option ${selectedPayment === 'cod' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    onChange={() => setSelectedPayment('cod')}
                    checked={selectedPayment === 'cod'}
                  />
                  <span className="custom-radio"></span>
                  <div className="method-details">
                    <span className="method-title">Cash on Delivery (COD)</span>
                    <p className="method-desc" style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>
                      Pay when you receive the package.
                    </p>
                  </div>
                </label>
              </div>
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
                      <p className="sp-price">₹{item.price.toFixed(2)}</p>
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

              <button className="place-order-btn" onClick={handlePlaceOrder} disabled={isPreparingOrder || Boolean(buyNowItem && !hasBuyNowItem)}>
                <Lock size={16} />
                {isPreparingOrder ? 'Preparing order...' : buyNowItem && !hasBuyNowItem ? 'Adding item...' : 'Continue on WhatsApp'}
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
            <h2 id="checkout-alert-title">Stock update</h2>
            <p>{checkoutAlert}</p>
            <button type="button" onClick={() => setCheckoutAlert('')}>Got it</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Checkout;
