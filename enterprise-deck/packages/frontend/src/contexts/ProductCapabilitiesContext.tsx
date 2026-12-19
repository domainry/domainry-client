import {
  type ProductCapabilities,
  resolveProductCapabilities,
} from '@verdent/core/types/productCapabilities';
import { createContext, type ReactNode, useContext } from 'react';

const ProductCapabilitiesContext = createContext<ProductCapabilities>(
  resolveProductCapabilities('public'),
);

export function ProductCapabilitiesProvider({
  capabilities,
  children,
}: {
  capabilities: ProductCapabilities;
  children: ReactNode;
}) {
  return (
    <ProductCapabilitiesContext.Provider value={capabilities}>
      {children}
    </ProductCapabilitiesContext.Provider>
  );
}

export function useProductCapabilities(): ProductCapabilities {
  return useContext(ProductCapabilitiesContext);
}
