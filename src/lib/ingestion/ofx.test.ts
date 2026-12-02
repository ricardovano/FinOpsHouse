import assert from "node:assert/strict";
import test from "node:test";
import { ofxAdapter } from "./ofx";
import { IngestionError } from "./types";

const SAMPLE = `OFXHEADER:100
DATA:OFXSGML
<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260115120000[-3:BRT]
<TRNAMT>-45.90
<FITID>abc123
<MEMO>PADARIA REAL
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260120
<TRNAMT>1500.00
<FITID>xyz789
<MEMO>PIX RECEBIDO &amp; CIA
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

test("ofxAdapter detecta o formato", () => {
  assert.equal(ofxAdapter.accepts({ filename: "extrato.ofx", content: "" }), true);
  assert.equal(
    ofxAdapter.accepts({ filename: "extrato.txt", content: SAMPLE }),
    true,
  );
  assert.equal(
    ofxAdapter.accepts({ filename: "extrato.csv", content: "a;b;c" }),
    false,
  );
});

test("ofxAdapter extrai transações, datas e identificadores", () => {
  const result = ofxAdapter.parse({ filename: "extrato.ofx", content: SAMPLE });
  assert.equal(result.transactions.length, 2);
  assert.equal(result.source, "OFX");
  assert.equal(result.warnings.length, 0);

  const [debit, credit] = result.transactions;
  assert.equal(debit.amountCents, -4590);
  assert.equal(debit.description, "PADARIA REAL");
  assert.equal(debit.externalId, "ofx-abc123");
  assert.equal(debit.postedAt.toISOString(), "2026-01-15T00:00:00.000Z");

  assert.equal(credit.amountCents, 150000);
  assert.equal(credit.description, "PIX RECEBIDO & CIA");
  assert.equal(result.periodStart?.toISOString(), "2026-01-15T00:00:00.000Z");
  assert.equal(result.periodEnd?.toISOString(), "2026-01-20T00:00:00.000Z");
});

test("ofxAdapter ignora transações inválidas com aviso", () => {
  const content = `<OFX><STMTTRN><DTPOSTED>20260101<TRNAMT>0<FITID>zero<MEMO>ZERO</STMTTRN>
<STMTTRN><DTPOSTED>20260102<TRNAMT>-10.00<FITID>ok<MEMO>OK</STMTTRN></OFX>`;
  const result = ofxAdapter.parse({ filename: "extrato.ofx", content });
  assert.equal(result.transactions.length, 1);
  assert.equal(result.warnings.length, 1);
});

test("ofxAdapter rejeita arquivo que não é OFX", () => {
  assert.throws(
    () => ofxAdapter.parse({ filename: "extrato.ofx", content: "nada aqui" }),
    (error: unknown) =>
      error instanceof IngestionError && error.code === "invalid",
  );
});

test("ofxAdapter rejeita OFX sem transações", () => {
  assert.throws(
    () =>
      ofxAdapter.parse({
        filename: "extrato.ofx",
        content: "<OFX><BANKTRANLIST></BANKTRANLIST></OFX>",
      }),
    (error: unknown) => error instanceof IngestionError && error.code === "empty",
  );
});
