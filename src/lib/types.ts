export type Group = { id: string; name: string; notes: string };
export type Brand = { id: string; group_id: string | null; name: string; notes: string };
export type BillingEntity = {
  id: string; brand_id: string; name: string; legal_name: string; address: string; country: string | null;
  vat_no: string | null; currency: string; uk_vat_taxable: boolean; po_required: boolean;
  supplier_registered: boolean; supplier_portal: string | null; required_docs: string; payment_terms_days: number;
  aliases: string[]; group_id: string | null; status_override: string | null; status_note: string;
};
export type Contact = {
  id: string; billing_entity_id: string | null; brand_id: string | null; name: string; role: string | null;
  email: string | null; phone: string | null; is_billing: boolean;
  is_commercial: boolean; is_primary: boolean; active: boolean; last_contact_on: string | null; notes: string;
};
export type Skill = { id: string; name: string; sort: number };
export type Level = "vip" | "professional" | "average";
export type Artist = {
  id: string; name: string; city: string | null; country: string | null; willing_to_travel: boolean;
  languages: string[]; skills: string[]; hourly_rate: number | null; day_rate: number | null; rate_currency: string;
  level: Level | null; do_not_book: boolean; blacklisted_by: string[]; covers: string | null;
  travel: "yes" | "potentially" | "no" | null; rate_note: string | null;
  agreement_signed: boolean; self_billing_agreed: boolean; email: string | null; phone: string | null;
  instagram: string | null; portfolio_url: string | null; notes: string; active: boolean; whatsapp_ok: boolean;
};
export type ArtistDoc = { id: string; artist_id: string; kind: string; file_path: string | null; expires_on: string | null; notes: string };
export type Stage = { id: string; name: string; color: string; sort: number; is_side_lane: boolean };
export type Job = {
  id: string; entity_id: string | null; billing_entity_id: string | null; stage_id: string | null; stage_sort: number;
  title: string; po_number: string | null; event_month: string | null; owner_id: string | null; notes: string;
  created_at: string; stage_changed_at: string; est_value: number | null; est_currency: string; archived: boolean; locked: boolean;
};
export type Booking = {
  id: string; job_id: string; venue: string | null; city: string | null; starts_at: string | null; ends_at: string | null;
  hours: number | null; artist_id: string | null; skill_id: string | null; artist_rate: number | null;
  artist_currency: string | null; travel_fees: number | null; chk_pl_ra: boolean; chk_pat: boolean;
  chk_poc_sent: boolean; chk_guidelines_sent: boolean; chk_test: boolean; notes: string;
  timezone: string | null; poc_name: string | null; poc_phone: string | null; share_token: string;
  artist_status: BookingStage; archived: boolean;
};
/** Set by the database: "confirmed" exactly when artist_id is set. */
export type BookingStage = "to_book" | "waiting" | "no_answer" | "rejected" | "confirmed";
export type ContactStatus = "waiting" | "confirmed" | "rejected" | "no_answer" | "released";
export type ArtistContact = {
  id: string; job_id: string; booking_id: string | null; artist_id: string; status: ContactStatus;
  contacted_on: string; notes: string;
};
export type DocType = "quote" | "invoice" | "credit_note";
export type DocStatus = "draft" | "sent" | "accepted" | "rejected" | "expired" | "paid" | "part_paid" | "overdue" | "void";
export type Doc = {
  id: string; doc_type: DocType; number: string | null; job_id: string | null; entity_id: string | null;
  billing_entity_id: string | null; bank_account_id: string | null; related_document_id: string | null;
  issue_date: string; valid_until: string | null; pay_by: string | null; currency: string; fx_rate_to_base: number | null;
  vat_applies: boolean; vat_rate: number; deposit_pct: number | null; stage_label: string | null; po_number: string | null;
  cancellation_terms: string; notes: string; status: DocStatus; sent_at: string | null; paid_at: string | null;
  title: string; attention: string; client_reference: string; amount_paid: number; created_at: string;
};
export type DocLine = {
  id: string; document_id: string; sort: number; description: string; quantity: number; unit_price: number;
  unit_cost: number | null; is_admin_fee: boolean;
};
export type DocTotals = {
  document_id: string; subtotal: number; vat: number; total: number; cost: number; subtotal_gbp: number; cost_gbp: number;
};
export type BankAccount = {
  id: string; entity_id: string | null; label: string; currency: string; bank_name: string; account_name: string;
  details: string; is_default: boolean; archived: boolean;
};
export type BusinessEntity = {
  id: string; name: string; short_code: string; address: string; company_no: string | null; vat_no: string | null; vat_registered: boolean;
};
export type ArtistPayment = {
  id: string; booking_id: string | null; artist_id: string; amount: number; currency: string; payment_month: string | null;
  artist_invoice_ref: string | null; paid_on: string | null; problem: boolean; notes: string; auto: boolean;
};
export type RateCardItem = { id: string; label: string; skill_id: string | null; unit: string; price: number; currency: string; sort: number };
