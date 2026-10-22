import { createHash } from "node:crypto";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { LegalSection } from "@/components/legal/legal-page";
import { TermsContent } from "@/components/legal/terms-content";
import { APP_NAME } from "@/lib/brand";
import {
  TERMS_EFFECTIVE_DATE,
  TERMS_VERSION,
  TERMS_VERSION_ID,
  TERMS_VERSION_LINE,
} from "@/lib/legal";

export interface TermsDocument {
  versionId: string;
  version: string;
  effectiveDate: string;
  versionLine: string;
  /** Plain text of the Terms, exactly what the hash covers. */
  text: string;
  /** SHA-256 of `text` as UTF-8, lowercase hex. */
  sha256: string;
}

const BLOCK_TAGS = new Set([
  "article",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "header",
  "li",
  "ol",
  "p",
  "section",
  "ul",
]);

type ElementProps = { children?: ReactNode; number?: string; title?: string };

function normalizeBlock(raw: string): string {
  return raw
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/**
 * Walks a React element tree and returns its visible text as blocks: one per
 * section heading ("1 About these terms"), paragraph or list item ("- ...").
 * Function components are never called (LegalSection's heading comes from its
 * props), so the tree must not hide text in hooks or state.
 */
export function elementTextBlocks(node: ReactNode): string[] {
  const blocks: string[] = [];
  let inline = "";
  const flush = () => {
    const text = normalizeBlock(inline);
    if (text) blocks.push(text);
    inline = "";
  };
  const visit = (current: ReactNode): void => {
    if (current == null || typeof current === "boolean") return;
    if (typeof current === "string" || typeof current === "number") {
      inline += String(current);
      return;
    }
    if (Array.isArray(current)) {
      for (const child of current) visit(child);
      return;
    }
    if (!isValidElement(current)) return;
    const { type, props } = current as ReactElement<ElementProps>;
    if (type === LegalSection) {
      flush();
      inline = props.number ? `${props.number} ${props.title}` : String(props.title);
      flush();
      visit(props.children);
      flush();
      return;
    }
    if (type === "br") {
      inline += "\n";
      return;
    }
    if (typeof type === "string" && BLOCK_TAGS.has(type)) {
      flush();
      if (type === "li") inline = "- ";
      visit(props.children);
      flush();
      return;
    }
    // Inline elements (links, bold) and fragments contribute their text only.
    visit(props.children);
  };
  visit(node);
  flush();
  return blocks;
}

/** The Terms as shown on /terms and in the pop-up, as plain text. */
export function renderTermsText(): string {
  const blocks = elementTextBlocks(TermsContent({}));
  return `${blocks.join("\n\n")}\n`.normalize("NFC");
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

let current: TermsDocument | null = null;

/**
 * The Terms version customers accept now. The text depends on lib/legal.ts,
 * the offer and the support email, which are fixed for the life of a server
 * process, so it is computed once.
 */
export function getCurrentTerms(): TermsDocument {
  if (current) return current;
  const text = renderTermsText();
  current = {
    versionId: TERMS_VERSION_ID,
    version: TERMS_VERSION,
    effectiveDate: TERMS_EFFECTIVE_DATE,
    versionLine: TERMS_VERSION_LINE,
    text,
    sha256: sha256Hex(text),
  };
  return current;
}

export const TERMS_DOWNLOAD_DIVIDER = "-".repeat(72);

/**
 * The downloadable copy: a short header, the divider, a blank line, then the
 * hashed text byte for byte, so anyone can check a saved copy against the
 * terms_sha256 in an acceptance record.
 */
export function termsDownloadText(
  terms: TermsDocument,
  input: { appUrl: string; downloadedAt: Date }
): string {
  const header = [
    `${APP_NAME}: Terms and Conditions`,
    terms.versionLine,
    `Version ID: ${terms.versionId}`,
    `SHA-256 of the text below the line: ${terms.sha256}`,
    `Copy of ${input.appUrl}/terms, downloaded ${input.downloadedAt.toISOString()}`,
  ];
  return `${header.join("\n")}\n${TERMS_DOWNLOAD_DIVIDER}\n\n${terms.text}`;
}

export function termsDownloadFilename(terms: TermsDocument): string {
  return `methoddata-sync-terms-v${terms.version.replace(/[^0-9A-Za-z.]+/g, "-")}.txt`;
}
