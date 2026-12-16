export type CustomerDTO = { id: number; name: string; address: string; place: string; gstin: string; phone: string; tallyLedger: string; pin?: string | null; state?: string | null; country?: string | null;
  district?: string | null; tin?: string | null; cstNo?: string | null; openingDr?: number | null; advanceCr?: number | null; kind?: string };
export type BranchDTO = { id: number; code: string; name: string; place: string; customerId: number | null; tallyLedger: string };
export type FeedDTO = { id: number; name: string; rate: number; bagWeight: number; tallyStockItem: string; sortOrder: number; productCode?: string | null; unit?: string | null; gstRate?: number | null; active?: boolean };

export type BillDTO = {
  id: number; billNo: number; date: string; customerId: number; remarks: string;
  tcsRate: number; tcs: number; totalQty: number; totalAmount: number; grandTotal: number; tallyStatus: string;
  damagedQty?: number; damagedRate?: number;
  items: { feedItemId: number | null; name: string; qty: number; rate: number }[];
  branches: { branchId: number | null; code: string; name: string; qty: number }[];
};

export type SavePayload = {
  id?: number; billNo?: number; date: string; customerId: number; remarks: string;
  tcsRate: number; tcs: number;
  damagedQty?: number; damagedRate?: number;
  items: { feedItemId: number; qty: number; rate: number }[];
  branches: { branchId: number; qty: number }[];
};
