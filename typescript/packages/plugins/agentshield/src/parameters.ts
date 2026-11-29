import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class PayeeCheckParameters extends createToolParameters(
    z.object({
        country: z
            .string()
            .optional()
            .describe("Register country of the company number, ISO 3166-1 alpha-2 (e.g. GB, FR, NO)"),
        number: z.string().optional().describe("Company number in the format of that country's official register"),
        vatid: z.string().optional().describe("EU VAT id with country prefix (e.g. DE136695976)"),
        lei: z.string().optional().describe("20-character Legal Entity Identifier"),
        name: z.string().optional().describe("Company name as written on the invoice"),
        iban: z.string().optional().describe("Beneficiary IBAN"),
    }),
) {}

export class TransferCheckParameters extends createToolParameters(
    z.object({
        iban: z.string().describe("Beneficiary IBAN"),
        bic: z.string().optional().describe("Beneficiary BIC"),
        amount: z.string().optional().describe("Decimal amount, e.g. 12.50"),
        currency: z.string().optional().describe("ISO 4217 currency code, e.g. EUR"),
        reference: z.string().optional().describe("Remittance text"),
        name: z.string().optional().describe("Beneficiary name"),
    }),
) {}

export class InvoiceCheckParameters extends createToolParameters(
    z.object({
        net: z.string().describe("Net amount, decimal string, e.g. 100.00"),
        vat: z.string().optional().describe("VAT amount, decimal string, e.g. 19.00"),
        gross: z.string().describe("Gross amount, decimal string, e.g. 119.00"),
        rate: z.string().optional().describe("VAT rate in percent. Defaults to the seller country standard rate"),
        country: z.string().optional().describe("Seller country, ISO 3166-1 alpha-2"),
    }),
) {}
