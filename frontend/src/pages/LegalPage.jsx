import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { 
    FaShieldAlt, FaFileContract, FaCookieBite, 
    FaArrowLeft,
    FaLock, FaCheckCircle, FaRegClock
} from 'react-icons/fa';
import './LegalPage.css';

const LegalPage = ({ defaultTab = 'privacy' }) => {
    const location = useLocation();
    const [activeTab, setActiveTab] = useState(defaultTab);

    const scrollToPolicy = (tab) => {
        setActiveTab(tab);
        document.getElementById(`${tab}-policy`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    useEffect(() => {
        let tab = defaultTab;
        if (location.pathname.includes('terms')) tab = 'terms';
        else if (location.pathname.includes('refund-policy')) tab = 'refund';
        else if (location.pathname.includes('product-pricing')) tab = 'products';
        else if (location.pathname.includes('shipping-delivery')) tab = 'shipping';
        else if (location.pathname.includes('cookies')) tab = 'cookies';
        else if (location.pathname.includes('privacy')) tab = 'privacy';

        setActiveTab(tab);
        if (tab === 'cookies') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            requestAnimationFrame(() => {
                document.getElementById(`${tab}-policy`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }
    }, [location.pathname, defaultTab]);

    return (
        <div className="legal-page-wrapper">
            <Header />

            <div className="legal-banner">
                <Link to="/home" className="legal-back-btn legal-top-back-btn">
                    <FaArrowLeft /> Back to Shop
                </Link>
                <div className="container legal-banner-content">
                    <span className="legal-badge">✨ Eve's Era Boutique</span>
                    <h1 className="legal-title">
                        Policies & <span className="highlight-text">Guidelines</span>
                    </h1>
                    <p className="legal-subtitle">
                        Transparency, security, and exceptional boutique service for every modern woman.
                    </p>
                    <div className="legal-last-updated">
                        <FaRegClock /> Last updated: {activeTab === 'cookies' ? 'March 2026' : '15 December 2026'}
                    </div>
                </div>
            </div>

            <main className="legal-main container">
                <div className="legal-navigation-bar">
                    {/* Tab Switcher */}
                    <div className="legal-tabs">
                        <button 
                            className={`legal-tab-btn ${activeTab === 'privacy' ? 'active' : ''}`}
                            onClick={() => scrollToPolicy('privacy')}
                        >
                            <FaShieldAlt /> <span className="legal-tab-label">Privacy Policy</span>
                        </button>
                        <button 
                            className={`legal-tab-btn ${activeTab === 'terms' ? 'active' : ''}`}
                            onClick={() => scrollToPolicy('terms')}
                        >
                            <FaFileContract /> <span className="legal-tab-label">Terms &amp; Conditions</span>
                        </button>
                        <button
                            className={`legal-tab-btn ${activeTab === 'refund' ? 'active' : ''}`}
                            onClick={() => scrollToPolicy('refund')}
                        >
                            <FaFileContract /> <span className="legal-tab-label">Refund &amp; Cancellation Policy</span>
                        </button>
                        <button
                            className={`legal-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
                            onClick={() => scrollToPolicy('products')}
                        >
                            <FaFileContract /> <span className="legal-tab-label">Products Details &amp; Pricing Policy</span>
                        </button>
                        <button
                            className={`legal-tab-btn ${activeTab === 'shipping' ? 'active' : ''}`}
                            onClick={() => scrollToPolicy('shipping')}
                        >
                            <FaFileContract /> <span className="legal-tab-label">Shipping &amp; Delivery Policy</span>
                        </button>
                    </div>
                </div>

                {/* TAB CONTENT: PRIVACY POLICY */}
                <div id="privacy-policy" className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper">
                                <FaShieldAlt />
                            </div>
                            <div>
                                <h2 className="policy-section-title">Privacy Policy</h2>
                                <p className="policy-lead">
                                    At Eve's Era, we respect your privacy and are committed to protecting your personal information.
                                </p>
                            </div>
                        </div>

                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>1. Information We Collect</h3>
                                <p>When you visit our website or place an order, we may collect the following information:</p>
                                <ul className="policy-checklist">
                                    <li>Name</li>
                                    <li>Mobile number</li>
                                    <li>Email address</li>
                                    <li>Billing and shipping address</li>
                                    <li>Order and purchase details</li>
                                    <li>Payment transaction details</li>
                                </ul>
                            </section>

                            <section className="policy-block">
                                <h3>2. How We Use Your Information</h3>
                                <p>We use your information to:</p>
                                <ul className="policy-checklist">
                                    <li>Process and deliver your orders.</li>
                                    <li>Send order confirmations and delivery updates.</li>
                                    <li>Respond to customer enquiries.</li>
                                    <li>Improve our products and shopping experience.</li>
                                    <li>Share promotional offers and updates, where permitted.</li>
                                </ul>
                            </section>

                            <section className="policy-block">
                                <h3>3. Payment Security</h3>
                                <p>All online payments are processed through secure third-party payment gateways. We do not store your complete debit card, credit card or banking credentials.</p>
                            </section>

                            <section className="policy-block">
                                <h3>4. Sharing of Information</h3>
                                <p>We may share necessary customer information with delivery partners, payment service providers and other service providers solely to fulfil your orders and operate our business.</p>
                                <p>We do not sell your personal information to third parties.</p>
                            </section>

                            <section className="policy-block">
                                <h3>5. Cookies</h3>
                                <p>Our website may use cookies to improve website performance, understand visitor behaviour and provide a better shopping experience.</p>
                            </section>

                            <section className="policy-block">
                                <h3>6. Data Security</h3>
                                <p>We take reasonable security measures to protect your personal information against unauthorized access, misuse or disclosure.</p>
                            </section>

                            <section className="policy-block">
                                <h3>7. Your Rights</h3>
                                <p>You may contact us to request access, correction or deletion of your personal information, subject to applicable legal requirements.</p>
                            </section>

                            <section className="policy-block">
                                <h3>8. Contact Us</h3>
                                <p>For any privacy-related questions, contact us:</p>
                                <ul className="policy-checklist">
                                    <li><strong>Business Name:</strong> Eve's Era</li>
                                    <li><strong>Email:</strong> <a href="mailto:eraeves7@gmail.com">eraeves7@gmail.com</a></li>
                                    <li><strong>Phone:</strong> +91 63742 26455</li>
                                    <li><strong>Address:</strong> 205 C, Gnanagiri Road, Near Anso Sports Academy, Sivakasi - 626123</li>
                                </ul>
                            </section>
                        </div>
                    </div>

                {/* TAB CONTENT: TERMS OF SERVICE */}
                <div id="terms-policy" className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper">
                                <FaFileContract />
                            </div>
                            <div>
                                <h2 className="policy-section-title">Terms & Conditions</h2>
                                <p className="policy-lead">
                                    Welcome to Eve's Era. By accessing or purchasing products through our website, you agree to the following Terms & Conditions.
                                </p>
                            </div>
                        </div>

                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>1. General</h3>
                                <p>Our website provides online shopping services for clothing, fashion and related products.</p>
                                <p>We reserve the right to update these terms whenever necessary.</p>
                            </section>

                            <section className="policy-block">
                                <h3>2. Product Information</h3>
                                <ul className="policy-checklist">
                                    <li>We make reasonable efforts to display accurate product images, descriptions, sizes and prices.</li>
                                    <li>Actual product colours may slightly vary depending on screen settings and lighting.</li>
                                    <li>Product availability is subject to stock.</li>
                                </ul>
                            </section>

                            <section className="policy-block">
                                <h3>3. Pricing and Payments</h3>
                                <ul className="policy-checklist">
                                    <li>All prices are displayed in Indian Rupees (INR).</li>
                                    <li>Prices may change without prior notice.</li>
                                    <li>Orders are confirmed only after successful payment or confirmation of an accepted payment method.</li>
                                </ul>
                            </section>

                            <section className="policy-block">
                                <h3>4. Order Confirmation</h3>
                                <p>After placing an order, customers will receive an order confirmation through the contact details provided.</p>
                                <p>We reserve the right to cancel orders in cases of stock unavailability, incorrect pricing or suspected fraudulent transactions.</p>
                            </section>

                            <section className="policy-block">
                                <h3>5. Shipping and Delivery</h3>
                                <p>Orders will be shipped to the delivery address provided by the customer. Delivery timelines may vary depending on the customer's location and courier service.</p>
                            </section>

                            <section className="policy-block">
                                <h3>6. Returns and Refunds</h3>
                                <p>Returns, exchanges and refunds are governed by our Refund &amp; Cancellation Policy.</p>
                            </section>

                            <section className="policy-block">
                                <h3>7. Customer Responsibilities</h3>
                                <p>Customers must provide accurate contact details, delivery addresses and order information while placing an order.</p>
                            </section>

                            <section className="policy-block">
                                <h3>8. Intellectual Property</h3>
                                <p>All website content, product images, logos, designs and written materials belong to Eve's Era or their respective owners. Unauthorized use is prohibited.</p>
                            </section>

                            <section className="policy-block">
                                <h3>9. Limitation of Liability</h3>
                                <p>We are not responsible for delays caused by courier partners, natural events or circumstances beyond our reasonable control.</p>
                            </section>

                            <section className="policy-block">
                                <h3>10. Contact Information</h3>
                                <p>For any questions regarding these terms:</p>
                                <ul className="policy-checklist">
                                    <li><strong>Business Name:</strong> Eve's Era</li>
                                    <li><strong>Email:</strong> <a href="mailto:eraeves7@gmail.com">eraeves7@gmail.com</a></li>
                                    <li><strong>Phone:</strong> +91 63742 26455</li>
                                </ul>
                            </section>
                        </div>
                    </div>

                <div id="refund-policy" className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper"><FaFileContract /></div>
                            <div>
                                <h2 className="policy-section-title">Refund &amp; Cancellation Policy</h2>
                                <p className="policy-lead">At Eve's Era, customer satisfaction is important to us. Please read our refund and cancellation guidelines before placing an order.</p>
                            </div>
                        </div>
                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>1. Order Cancellation</h3>
                                <ul className="policy-checklist">
                                    <li>Customers can request cancellation before the order is shipped.</li>
                                    <li>Once an order has been shipped, cancellation may not be possible.</li>
                                    <li>Approved prepaid order cancellations will be refunded to the original payment method.</li>
                                </ul>
                            </section>
                            <section className="policy-block">
                                <h3>2. Return Eligibility</h3>
                                <p>Products may be eligible for return under the following conditions:</p>
                                <ul className="policy-checklist">
                                    <li>The product received is damaged.</li>
                                    <li>The wrong product has been delivered.</li>
                                    <li>The product has a manufacturing defect.</li>
                                </ul>
                                <p>Customers must report eligible issues within 48 hours of delivery.</p>
                            </section>
                            <section className="policy-block">
                                <h3>3. Return Conditions</h3>
                                <ul className="policy-checklist">
                                    <li>Products must be unused and unwashed.</li>
                                    <li>Original tags and packaging must be intact.</li>
                                    <li>Customers may be required to provide product images or an unboxing video for verification.</li>
                                </ul>
                            </section>
                            <section className="policy-block">
                                <h3>4. Non-Returnable Products</h3>
                                <p>The following products may not be eligible for return:</p>
                                <ul className="policy-checklist">
                                    <li>Used or washed clothing.</li>
                                    <li>Products without original tags.</li>
                                    <li>Products damaged due to customer handling.</li>
                                    <li>Products returned after the eligible reporting period.</li>
                                    <li>Products specifically marked as non-returnable.</li>
                                </ul>
                            </section>
                            <section className="policy-block">
                                <h3>5. Refund Process</h3>
                                <p>Once the returned product is received and inspected, we will notify the customer regarding refund approval.</p>
                                <p>Approved refunds will be processed to the original payment method within 5–7 business days, subject to payment provider processing times.</p>
                            </section>
                            <section className="policy-block">
                                <h3>6. Exchange Policy</h3>
                                <p>Exchanges may be provided for eligible products, subject to stock availability and approval.</p>
                            </section>
                            <section className="policy-block">
                                <h3>7. Shipping Charges</h3>
                                <p>Return shipping charges will be communicated during the return process. For verified wrong or damaged products, return shipping costs will be borne by the business.</p>
                            </section>
                            <section className="policy-block">
                                <h3>8. How to Request a Return</h3>
                                <p>Contact our customer support team with:</p>
                                <ul className="policy-checklist">
                                    <li>Order ID</li>
                                    <li>Registered mobile number</li>
                                    <li>Product details</li>
                                    <li>Images or videos showing the issue</li>
                                </ul>
                                <p><strong>Email:</strong> <a href="mailto:eraeves7@gmail.com">eraeves7@gmail.com</a></p>
                                <p><strong>Phone / WhatsApp:</strong> +91 63742 26455</p>
                            </section>
                            <p><strong>Note:</strong> Refunds and returns will be handled in accordance with applicable consumer protection laws.</p>
                        </div>
                    </div>

                <div id="products-policy" className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper"><FaFileContract /></div>
                            <div>
                                <h2 className="policy-section-title">Products Details &amp; Pricing Policy</h2>
                                <p className="policy-lead">At Eve's Era, we offer a collection of stylish and comfortable Kurtis designed for everyday wear and special occasions.</p>
                            </div>
                        </div>
                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>Product Information</h3>
                                <p>Each product listed on our website includes the following details:</p>
                                <ul className="policy-checklist">
                                    <li>Product Name</li>
                                    <li>Product Images</li>
                                    <li>Product Description</li>
                                    <li>Fabric Type</li>
                                    <li>Available Sizes</li>
                                    <li>Available Colours</li>
                                    <li>Product Price</li>
                                    <li>Stock Availability</li>
                                </ul>
                            </section>
                            <section className="policy-block">
                                <h3>Pricing Details</h3>
                                <ul className="policy-checklist">
                                    <li>All product prices are displayed in Indian Rupees (INR).</li>
                                    <li>The prices displayed on the website are inclusive of applicable taxes unless otherwise mentioned.</li>
                                    <li>Shipping charges, if applicable, will be displayed during checkout.</li>
                                    <li>Product prices may change without prior notice.</li>
                                    <li>Discounts and promotional offers are subject to availability and applicable terms.</li>
                                </ul>
                            </section>
                            <section className="policy-block">
                                <h3>Size &amp; Colour Information</h3>
                                <p>Customers are requested to check the available sizes and colour options before placing an order. Actual product colours may slightly vary depending on screen settings and lighting conditions.</p>
                            </section>
                            <section className="policy-block">
                                <h3>Product Availability</h3>
                                <p>All products are subject to stock availability. If an ordered product becomes unavailable, we will notify the customer and process an applicable refund.</p>
                            </section>
                            <section className="policy-block">
                                <p>For product-related enquiries, please contact our customer support team.</p>
                                <p><strong>Contact Details:</strong></p>
                                <ul className="policy-checklist">
                                    <li><strong>Business Name:</strong> Eve's Era</li>
                                    <li><strong>Email:</strong> <a href="mailto:eraeves7@gmail.com">eraeves7@gmail.com</a></li>
                                    <li><strong>Phone / WhatsApp:</strong> +91 63742 26455</li>
                                </ul>
                            </section>
                        </div>
                    </div>

                <div id="shipping-policy" className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper"><FaFileContract /></div>
                            <div>
                                <h2 className="policy-section-title">Shipping &amp; Delivery Policy</h2>
                                <p className="policy-lead">At Eve's Era, we aim to deliver your favourite fashion products safely and on time.</p>
                            </div>
                        </div>
                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>1. Order Processing</h3>
                                <p>Orders are generally processed same day after successful order confirmation.</p>
                                <p>Orders placed on Sundays or public holidays may take additional processing time.</p>
                            </section>
                            <section className="policy-block">
                                <h3>2. Delivery Timeline</h3>
                                <p>Estimated delivery timelines:</p>
                                <ul className="policy-checklist">
                                    <li>Tamil Nadu: 2–5 business days.</li>
                                    <li>Other Indian States: 4–8 business days.</li>
                                    <li>Remote Locations: 7–12 business days.</li>
                                </ul>
                                <p>Delivery timelines are estimates and may vary depending on the courier partner and destination.</p>
                            </section>
                            <section className="policy-block">
                                <h3>3. Shipping Charges</h3>
                                <p>Shipping charges, if applicable, will be displayed during checkout before payment.</p>
                                <p>Free shipping offers may be available on selected orders or promotional campaigns.</p>
                            </section>
                            <section className="policy-block">
                                <h3>4. Order Tracking</h3>
                                <p>Once your order is shipped, tracking details will be shared through SMS, WhatsApp or email, wherever available.</p>
                            </section>
                            <section className="policy-block">
                                <h3>5. Incorrect Address</h3>
                                <p>Customers are responsible for providing accurate delivery information. Additional charges may apply for address correction or re-shipping.</p>
                            </section>
                            <section className="policy-block">
                                <h3>6. Delayed or Missing Orders</h3>
                                <p>If your order is delayed or tracking information is unavailable, please contact our customer support team.</p>
                            </section>
                            <section className="policy-block">
                                <h3>7. Damaged Packages</h3>
                                <p>If you receive a damaged package, contact us within 48 hours of delivery with supporting images or an unboxing video.</p>
                            </section>
                            <section className="policy-block">
                                <h3>8. Contact Information</h3>
                                <p>For shipping-related enquiries:</p>
                                <ul className="policy-checklist">
                                    <li><strong>Business Name:</strong> Eve's Era</li>
                                    <li><strong>Email:</strong> <a href="mailto:eraeves7@gmail.com">eraeves7@gmail.com</a></li>
                                    <li><strong>Phone / WhatsApp:</strong> +91 63742 26455</li>
                                </ul>
                            </section>
                        </div>
                    </div>

                {/* TAB CONTENT: COOKIE POLICY */}
                {activeTab === 'cookies' && (
                    <div className="policy-content-card">
                        <div className="policy-header">
                            <div className="policy-icon-wrapper">
                                <FaCookieBite />
                            </div>
                            <div>
                                <h2 className="policy-section-title">Cookie Policy</h2>
                                <p className="policy-lead">
                                    Discover how Eve's Era utilizes cookies to deliver a responsive, personalized, and delightful shopping journey.
                                </p>
                            </div>
                        </div>

                        <div className="policy-body">
                            <section className="policy-block">
                                <h3>1. What Are Cookies?</h3>
                                <p>
                                    Cookies are small text files stored securely on your browser or device when you visit websites. They help the platform remember your actions, preferences, and session state so you don't need to re-enter details repeatedly.
                                </p>
                            </section>

                            <section className="policy-block">
                                <h3>2. Categories of Cookies We Use</h3>
                                <div className="cookie-types-grid">
                                    <div className="cookie-type-card">
                                        <div className="cookie-type-header">
                                            <FaCheckCircle className="check-icon" />
                                            <h4>Essential Cookies</h4>
                                        </div>
                                        <p>Mandatory for website functionality. They keep items in your shopping bag, secure checkout steps, and maintain user login authentication.</p>
                                    </div>

                                    <div className="cookie-type-card">
                                        <div className="cookie-type-header">
                                            <FaCheckCircle className="check-icon" />
                                            <h4>Preference Cookies</h4>
                                        </div>
                                        <p>Remember your selections like wishlist garments, filter choices, and display styles to provide tailored recommendations.</p>
                                    </div>

                                    <div className="cookie-type-card">
                                        <div className="cookie-type-header">
                                            <FaCheckCircle className="check-icon" />
                                            <h4>Performance Cookies</h4>
                                        </div>
                                        <p>Help us evaluate page load speeds, popular collection visits, and user interface responsiveness to constantly refine the boutique.</p>
                                    </div>
                                </div>
                            </section>

                            <section className="policy-block">
                                <h3>3. Third-Party Payment Cookies</h3>
                                <p>
                                    When you process payments via Visa, Mastercard, Google Pay, Apple Pay, or PayPal, secure tokenized cookies may be used by the gateway solely to ensure fraud protection and PCI-DSS compliance.
                                </p>
                            </section>

                            <section className="policy-block">
                                <h3>4. Controlling Your Cookie Settings</h3>
                                <p>
                                    You can adjust or disable cookie permissions at any time through your browser preferences. Note that disabling essential cookies may prevent you from saving items to your bag or completing orders.
                                </p>
                            </section>
                        </div>
                    </div>
                )}

            </main>

            <Footer />
        </div>
    );
};

export default LegalPage;
