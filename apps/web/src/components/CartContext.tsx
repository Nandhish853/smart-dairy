'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import {
  fetchCustomerCart,
  removeCustomerCartItem,
  upsertCustomerCartItem,
  type StoreProduct,
} from '@/lib/api';

export interface LocalCartItem {
  productId: string;
  name: string;
  unitLabel: string;
  effectivePrice: number;
  stockQuantity: number;
  quantity: number;
}

interface CartContextValue {
  items: LocalCartItem[];
  totalItems: number;
  subtotal: number;
  addItem: (product: StoreProduct, quantity?: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  clearLocalCart: () => void;
  refreshCart: () => Promise<void>;
}

const STORAGE_KEY = 'smart_dairy_guest_cart';
const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<LocalCartItem[]>([]);

  const refreshCart = useCallback(async () => {
    if (user?.role === 'CUSTOMER') {
      try {
        const res = await fetchCustomerCart();
        setItems(
          res.items.map((i) => ({
            productId: i.product_id,
            name: i.name,
            unitLabel: `${i.unit_quantity} ${i.custom_unit_label || i.unit_type}`,
            effectivePrice: Number(i.effective_price),
            stockQuantity: Number(i.stock_quantity),
            quantity: Number(i.quantity),
          })),
        );
        return;
      } catch {
        // Fallback to local if API unreachable
      }
    }

    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          setItems(JSON.parse(raw) as LocalCartItem[]);
          return;
        }
      } catch {
        // Ignore storage errors
      }
    }
    setItems([]);
  }, [user]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  function persistLocal(next: LocalCartItem[]) {
    setItems(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  }

  const addItem = useCallback(
    async (product: StoreProduct, quantity = 1) => {
      const existing = items.find((i) => i.productId === product.id);
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      const available = Number(product.stock_quantity);
      if (nextQty > available) {
        throw new Error(`Only ${available} available in stock.`);
      }

      if (user?.role === 'CUSTOMER') {
        await upsertCustomerCartItem(product.id, nextQty);
        await refreshCart();
        return;
      }

      const unitLabel = `${product.unit_quantity} ${product.custom_unit_label || product.unit_type}`;
      const nextItem: LocalCartItem = {
        productId: product.id,
        name: product.name,
        unitLabel,
        effectivePrice: Number(product.effective_price),
        stockQuantity: available,
        quantity: nextQty,
      };
      const nextList = existing
        ? items.map((i) => (i.productId === product.id ? nextItem : i))
        : [...items, nextItem];
      persistLocal(nextList);
    },
    [items, refreshCart, user],
  );

  const updateQuantity = useCallback(
    async (productId: string, quantity: number) => {
      if (quantity <= 0) {
        if (user?.role === 'CUSTOMER') {
          await removeCustomerCartItem(productId);
          await refreshCart();
        } else {
          persistLocal(items.filter((i) => i.productId !== productId));
        }
        return;
      }

      if (user?.role === 'CUSTOMER') {
        await upsertCustomerCartItem(productId, quantity);
        await refreshCart();
        return;
      }

      persistLocal(items.map((i) => (i.productId === productId ? { ...i, quantity } : i)));
    },
    [items, refreshCart, user],
  );

  const removeItem = useCallback(
    async (productId: string) => {
      if (user?.role === 'CUSTOMER') {
        await removeCustomerCartItem(productId);
        await refreshCart();
        return;
      }
      persistLocal(items.filter((i) => i.productId !== productId));
    },
    [items, refreshCart, user],
  );

  const clearLocalCart = useCallback(() => {
    persistLocal([]);
  }, []);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = Math.round(items.reduce((sum, i) => sum + i.effectivePrice * i.quantity, 0) * 100) / 100;

  return (
    <CartContext.Provider
      value={{ items, totalItems, subtotal, addItem, updateQuantity, removeItem, clearLocalCart, refreshCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
