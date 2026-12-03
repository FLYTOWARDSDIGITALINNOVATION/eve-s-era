import API_BASE_URL from '../api';
// src/context/CartContext.jsx
import { createContext, useContext, useState, useEffect, useRef } from "react";

const CartContext = createContext();

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState([]);
  const cartMutationRevision = useRef(0);
  const user = JSON.parse(localStorage.getItem("user"));
  const userEmail = user?.email;

  useEffect(() => {
    if (userEmail) {
      const requestRevision = cartMutationRevision.current;
      fetch(`${API_BASE_URL}/cart/${userEmail}`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            const productIds = [...new Set(data.map((item) => item.parentProductId || item.productId).filter(Boolean))];
            Promise.all(productIds.map(async (productId) => {
              try {
                const response = await fetch(`${API_BASE_URL}/products/${productId}`);
                return response.ok ? [productId, await response.json()] : [productId, null];
              } catch {
                return [productId, null];
              }
            })).then((products) => {
              if (requestRevision !== cartMutationRevision.current) return;
              const productsById = Object.fromEntries(products.filter(([, product]) => product));
              setCart(data.map((item) => {
                const product = productsById[item.parentProductId || item.productId];
                if (!product) return item;
                const supplier = item.supplierProductId
                  ? product.similarProducts?.find((entry) => String(entry._id) === String(item.supplierProductId))
                  : null;
                const current = supplier || product;
                return {
                  ...item,
                  name: current.name || item.name,
                  price: Number(current.price ?? item.unitPrice ?? item.price),
                  unitPrice: Number(current.price ?? item.unitPrice ?? item.price),
                  stock: current.stock ?? product.stock,
                  img: current.image || item.img || item.image,
                  image: current.image || item.image || item.img,
                };
              }));
            });
          }
        })
        .catch(err => console.error("Failed to fetch cart:", err));
    }
  }, [userEmail]);

  const addToCart = async (product) => {
    cartMutationRevision.current += 1;
    const pid = product.productId || product.parentProductId || product._id || product.id;
    const supplierProductId = product.supplierProductId || "";
    const itemSize = product.size || "";

    const newCartItem = {
      ...product,
      productId: pid,
      parentProductId: product.parentProductId || pid,
      supplierProductId,
      size: itemSize,
      qty: product.qty || 1,
      price: Number(product.price),
      unitPrice: Number(product.unitPrice ?? product.price),
      stock: product.stock,
    };

    setCart(prev => {
      const exists = prev.find(p => p.productId === pid && (p.supplierProductId || "") === supplierProductId && (p.size || "") === itemSize);
      if (exists) {
        return prev.map(p =>
          p.productId === pid && (p.supplierProductId || "") === supplierProductId && (p.size || "") === itemSize
            ? {
                ...p,
                name: product.name || p.name,
                price: Number(product.price ?? p.price),
                unitPrice: Number(product.unitPrice ?? product.price ?? p.unitPrice ?? p.price),
                stock: product.stock ?? p.stock,
                image: product.image || product.img || p.image,
                img: product.image || product.img || p.img,
                qty: p.qty + (product.qty || 1),
              }
            : p
        );
      }
      return [...prev, newCartItem];
    });

    if (userEmail) {
      try {
        await fetch(`${API_BASE_URL}/cart`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userEmail,
            productId: pid,
            supplierProductId,
            name: product.name,
            price: product.price,
            unitPrice: product.unitPrice ?? product.price,
            stock: product.stock,
            img: product.image || product.img,
            size: itemSize,
            qty: product.qty || 1
          })
        });
      } catch (err) {
        console.error("Failed to sync add to cart:", err);
      }
    }

    return true; // ✅ IMPORTANT (for toast)
  };

  const removeFromCart = async (id, supplierProductId = "") => {
    cartMutationRevision.current += 1;
    setCart(prev => prev.filter(p => !(String(p.productId) === String(id) && (p.supplierProductId || "") === supplierProductId)));

    if (userEmail) {
      try {
        const supplierQuery = supplierProductId ? `?supplierProductId=${encodeURIComponent(supplierProductId)}` : "";
        await fetch(`${API_BASE_URL}/cart/${userEmail}/${id}${supplierQuery}`, {
          method: "DELETE"
        });
      } catch (err) {
        console.error("Failed to sync remove from cart:", err);
      }
    }
  };

  const updateQty = async (id, newQty, supplierProductId = "") => {
    cartMutationRevision.current += 1;
    if (newQty < 1) {
      removeFromCart(id, supplierProductId);
      return;
    }

    setCart(prev =>
      prev.map(p =>
        String(p.productId) === String(id) && (p.supplierProductId || "") === supplierProductId
          ? { ...p, qty: Number(newQty) }
          : p
      )
    );

    if (userEmail) {
      try {
        await fetch(`${API_BASE_URL}/cart/update-qty`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userEmail,
            productId: id,
            supplierProductId,
            qty: newQty
          })
        });
      } catch (err) {
        console.error("Failed to sync update qty:", err);
      }
    }
  };

  return (
    <CartContext.Provider value={{ cart, addToCart, removeFromCart, updateQty }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);



