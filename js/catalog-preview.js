// Confirmed inventory account from the username migration; never trust display names or user metadata.
const previewAccount = '17870e18-1350-4a2f-977d-eefb9f483261';
export const canPreviewCatalog = member => member?.user_id === previewAccount;
export const loadPrintedCatalog = () => import('./catalog-print.js?v=11');
