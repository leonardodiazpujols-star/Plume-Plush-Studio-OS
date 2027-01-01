import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { bankReady, fmtDate, money } from "@/lib/format";
import type { BankAccount, BillingEntity, BusinessEntity, Doc, DocLine } from "@/lib/types";

const pink = "#A77D8B";
const s = StyleSheet.create({
  page: { padding: 40, fontSize: 9, fontFamily: "Helvetica", color: "#2C2C2C" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  logo: { width: 190, marginTop: 12 },
  title: { fontFamily: "Times-Roman", fontSize: 34, letterSpacing: 1 },
  row: { flexDirection: "row" },
  bold: { fontFamily: "Helvetica-Bold" },
  small: { fontSize: 8, color: "#555" },
  th: { fontFamily: "Helvetica-Bold", paddingVertical: 8, borderBottom: "1pt solid #2C2C2C", borderTop: "1pt solid #2C2C2C" },
  td: { paddingVertical: 10, borderBottom: "0.5pt solid #DDD" },
});
const W = { item: "52%", qty: "14%", unit: "17%", total: "17%" };

export function DocumentPDF({ doc, lines, client, bank, entity }: { doc: Doc; lines: DocLine[]; client: BillingEntity | null; bank: BankAccount | null; entity: BusinessEntity | null }) {
  const title = doc.doc_type === "quote" ? "QUOTE" : doc.doc_type === "invoice" ? "INVOICE" : "CREDIT NOTE";
  const sub = lines.reduce((a, l) => a + Number(l.quantity) * Number(l.unit_price), 0);
  const vat = doc.vat_applies ? (sub * Number(doc.vat_rate)) / 100 : 0;
  const cur = doc.currency;
  const sign = doc.doc_type === "credit_note" ? "−" : "";
  return (
    <Document title={`${title} ${doc.number ?? ""}`} author="Plume & Plush">
      <Page size="A4" style={s.page}>
        <View style={s.top}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image style={s.logo} src={path.join(process.cwd(), "public", "wordmark-charcoal.png")} />
          <Text style={s.title}>{title}</Text>
        </View>

        <View style={[s.row, { justifyContent: "space-between", marginTop: 28 }]}>
          <View style={{ width: "55%" }}>
            <Text style={[s.bold, { marginBottom: 6 }]}>{doc.doc_type === "quote" ? "PREPARED FOR:" : "BILLED TO:"}</Text>
            <Text>{client?.legal_name || client?.name || ""}</Text>
            {client?.address ? <Text>{client.address}</Text> : null}
            {client?.vat_no ? <Text>{client.vat_no}</Text> : null}
            {doc.attention ? <Text style={{ marginTop: 4 }}>For the attention of {doc.attention}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.bold}>{title === "CREDIT NOTE" ? "Credit note" : title === "QUOTE" ? "Quote" : "Invoice"} No. {doc.number}</Text>
            <Text>{fmtDate(doc.issue_date, "long")}</Text>
            {doc.po_number ? <Text>PO {doc.po_number}</Text> : null}
            {doc.client_reference ? <Text>Ref. {doc.client_reference}</Text> : null}
            {doc.doc_type === "quote" && doc.valid_until ? <Text style={s.small}>Valid until {fmtDate(doc.valid_until, "long")}</Text> : null}
          </View>
        </View>

        {doc.title ? <Text style={[s.bold, { marginTop: 20, color: pink }]}>{doc.title}</Text> : null}

        <View style={[s.row, { marginTop: 14 }]}>
          <Text style={[s.th, { width: W.item }]}>Item</Text>
          <Text style={[s.th, { width: W.qty, textAlign: "center" }]}>Quantity</Text>
          <Text style={[s.th, { width: W.unit, textAlign: "center" }]}>Unit Price</Text>
          <Text style={[s.th, { width: W.total, textAlign: "right" }]}>Total</Text>
        </View>
        {lines.map((l) => (
          <View key={l.id} style={s.row} wrap={false}>
            <Text style={[s.td, { width: W.item, paddingRight: 10 }]}>{l.description}</Text>
            <Text style={[s.td, { width: W.qty, textAlign: "center" }]}>{Number(l.quantity)}</Text>
            <Text style={[s.td, { width: W.unit, textAlign: "center" }]}>{money(l.unit_price, cur)}</Text>
            <Text style={[s.td, { width: W.total, textAlign: "right" }]}>{money(Number(l.quantity) * Number(l.unit_price), cur)}</Text>
          </View>
        ))}

        {doc.stage_label ? <Text style={[s.bold, { textAlign: "center", marginTop: 14 }]}>{doc.stage_label}</Text> : null}

        <View style={{ alignSelf: "flex-end", width: 220, marginTop: 14 }}>
          <View style={[s.row, { justifyContent: "space-between", paddingVertical: 6, borderBottom: "0.5pt solid #DDD" }]}><Text style={s.bold}>Subtotal</Text><Text>{sign}{money(sub, cur)}</Text></View>
          <View style={[s.row, { justifyContent: "space-between", paddingVertical: 6, borderBottom: "0.5pt solid #DDD" }]}><Text style={s.bold}>VAT{doc.vat_applies ? ` ${doc.vat_rate}%` : ""}</Text><Text>{doc.vat_applies ? `${sign}${money(vat, cur)}` : "n/a"}</Text></View>
          <View style={[s.row, { justifyContent: "space-between", paddingVertical: 8 }]}><Text style={[s.bold, { fontSize: 11 }]}>Total</Text><Text style={[s.bold, { fontSize: 13 }]}>{sign}{money(sub + vat, cur)}</Text></View>
          {doc.deposit_pct ? <View style={[s.row, { justifyContent: "space-between" }]}><Text>Deposit {Number(doc.deposit_pct)}%</Text><Text>{money(((sub + vat) * Number(doc.deposit_pct)) / 100, cur)}</Text></View> : null}
        </View>

        {doc.notes ? <Text style={{ marginTop: 16 }}>{doc.notes}</Text> : null}
        {doc.doc_type === "quote" && doc.cancellation_terms ? <Text style={[s.small, { marginTop: 10 }]}>Cancellation: {doc.cancellation_terms}</Text> : null}

        <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto" }]} wrap={false}>
          <View style={{ width: "60%" }}>
            {doc.doc_type !== "credit_note" && bank ? <>
              <Text style={[s.bold, { marginBottom: 6 }]}>PAYMENT INFORMATION</Text>
              {bank.bank_name ? <Text style={{ marginBottom: 6 }}>{bank.bank_name}</Text> : null}
              {bank.account_name ? <Text>Account Name: {bank.account_name}</Text> : null}
              {bankReady(bank) ? <Text>{bank.details}</Text> : null}
              {doc.pay_by ? <Text style={{ marginTop: 8 }}><Text style={s.bold}>Pay by: </Text>{fmtDate(doc.pay_by, "long")}</Text> : null}
            </> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[s.bold, { marginBottom: 4 }]}>{entity?.name ?? "Plume & Plush"}</Text>
            {(entity?.address ?? "").split("\n").map((l, i) => <Text key={i}>{l}</Text>)}
            {entity?.company_no ? <Text style={s.small}>Company no. {entity.company_no}</Text> : null}
            {entity?.vat_no ? <Text style={s.small}>VAT {entity.vat_no}</Text> : null}
          </View>
        </View>
      </Page>
    </Document>
  );
}
