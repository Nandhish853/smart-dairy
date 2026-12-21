'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import {
  fetchCustomerCart,
  removeCustomerCartItem,
  upsertCustomerCartItem,
  type StoreCombo,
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

export interface LocalCartCombo {
  comboId: string;
  title: string;
  offerPrice: number;
  quantity: number;
}

interface CartContextValue {
  items: LocalCartItem[];
  combos: LocalCartCombo[];
  totalItems: number;
  subtotal: number;
  addItem: (product: StoreProduct, quantity?: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  addCombo: (combo: StoreCombo) => void;
  updateComboQuantity: (comboId: string, quantity: number) => void;
  clearLocalCart: () => void;
  refreshCart: () => Promise<void>;
}

const STORAGE_KEY = 'smart_dairy_guest_cart';
const COMBO_STORAGE_KEY = 'smart_dairy_combo_cart';
const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<LocalCartItem[]>([]);
  const [combos, setCombos] = useState<LocalCartCombo[]>([]);

  const refreshCart = useCallback(async () => {
    if (typeof window !== 'undefined') {
      try {
        const rawCombos = window.localStorage.getItem(COMBO_STORAGE_KEY);
        if (rawCombos) {
          setCombos(JSON.parse(rawCombos) as LocalCartCombo[]);
        }
      } catch {
        // Ignore storage errors
      }
    }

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
        // Fallback to local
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
        // Ignore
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

  function persistCombos(next: LocalCartCombo[]) {
    setCombos(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(COMBO_STORAGE_KEY, JSON.stringify(next));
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

  const addCombo = useCallback(
    (combo: StoreCombo) => {
      const existing = combos.find((c) => c.comboId === combo.id);
      const next = existing
        ? combos.map((c) => (c.comboId === combo.id ? { ...c, quantity: c.quantity + 1 } : c))
        : [
            ...combos,
            {
              comboId: combo.id,
              title: combo.title,
              offerPrice: Number(combo.offer_price),
              quantity: 1,
            },
          ];
      persistCombos(next);
    },
    [combos],
  );

  const updateComboQuantity = useCallback(
    (comboId: string, quantity: number) => {
      if (quantity <= 0) {
        persistCombos(combos.filter((c) => c.comboId !== comboId));
        return;
      }
      persistCombos(combos.map((c) => (c.comboId === comboId ? { ...c, quantity } : c)));
    },
    [combos],
  );

  const clearLocalCart = useCallback(() => {
    persistLocal([]);
    persistCombos([]);
  }, []);

  const totalItems =
    items.reduce((sum, i) => sum + i.quantity, 0) + combos.reduce((sum, c) => sum + c.quantity, 0);

  const subtotal =
    Math.round(
      (items.reduce((sum, i) => sum + i.effectivePrice * i.quantity, 0) +
        combos.reduce((sum, c) => sum + c.offerPrice * c.quantity, 0)) *
        100,
    ) / 100;

  return (
    <CartContext.Provider
      value={{
        items,
        combos,
        totalItems,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
        addCombo,
        updateComboQuantity,
        clearLocalCart,
        refreshCart,
      }}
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
