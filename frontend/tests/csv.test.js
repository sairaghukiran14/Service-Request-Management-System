/**
 * Unit tests for lib/csv.js (CSV escaping, building, paging through results, and
 * the browser download). Run with: npm test
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CSV_HEADERS,
  buildRequestsCsv,
  downloadRequestsCsv,
  escapeCsvCell,
  fetchAllMatchingRequests,
} from "../lib/csv.js";

describe("CSV export utilities", () => {
  describe("escapeCsvCell", () => {
    it("handles null, undefined, and plain strings", () => {
      assert.equal(escapeCsvCell(null), "");
      assert.equal(escapeCsvCell(undefined), "");
      assert.equal(escapeCsvCell("Acme Corp"), "Acme Corp");
      assert.equal(escapeCsvCell(42), "42");
    });

    it("escapes commas, double quotes, and newlines per RFC 4180", () => {
      assert.equal(escapeCsvCell('Acme, "LLC"'), '"Acme, ""LLC"""');
      assert.equal(escapeCsvCell("Line 1\nLine 2"), '"Line 1\nLine 2"');
      assert.equal(escapeCsvCell("Line 1\r\nLine 2"), '"Line 1\r\nLine 2"');
    });

    it("neutralizes spreadsheet formula-injection prefixes", () => {
      assert.equal(escapeCsvCell("=CMD('calc')"), "'=CMD('calc')");
      assert.equal(escapeCsvCell("+1+1"), "'+1+1");
      assert.equal(escapeCsvCell("-10"), "'-10");
      assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
      assert.equal(escapeCsvCell("=1,2"), "\"'=1,2\"");
    });
  });

  describe("buildRequestsCsv", () => {
    it("generates UTF-8 BOM header and CRLF-delimited rows", () => {
      const csv = buildRequestsCsv([
        {
          id: "SERVICE-12345678",
          client_name: "Alice Johnson",
          email: "alice@acmecorp.com",
          company_name: 'Acme, "Corp"',
          service_type: "Bookkeeping",
          priority: "High",
          status: "Pending",
          due_date: "2026-12-15",
          description: "Q4 books\nClosing entries",
          created_at: "2026-12-01T00:00:00.000Z",
          updated_at: "2026-12-01T00:00:00.000Z",
        },
      ]);

      assert.ok(csv.startsWith("\uFEFF"));
      const lines = csv.slice(1).split("\r\n");
      assert.equal(lines[0], CSV_HEADERS.join(","));
      assert.equal(
        lines[1],
        'SERVICE-12345678,Alice Johnson,alice@acmecorp.com,"Acme, ""Corp""",Bookkeeping,High,Pending,2026-12-15,"Q4 books\nClosing entries",2026-12-01T00:00:00.000Z,2026-12-01T00:00:00.000Z'
      );
    });

    it("returns headers only when the requests array is empty", () => {
      const csv = buildRequestsCsv([]);
      assert.equal(csv, `\uFEFF${CSV_HEADERS.join(",")}`);
    });
  });

  describe("fetchAllMatchingRequests", () => {
    it("collects multiple pages while forwarding active filters and sort order", async () => {
      const calls = [];
      const fakePage1 = Array.from({ length: 100 }, (_, i) => ({
        id: `SERVICE-${String(i + 1).padStart(8, "0")}`,
      }));
      const fakePage2 = Array.from({ length: 25 }, (_, i) => ({
        id: `SERVICE-${String(i + 101).padStart(8, "0")}`,
      }));

      const fetchPage = async (params) => {
        calls.push(params);
        if (params.offset === 0) {
          return { data: fakePage1, meta: { total: 125 } };
        }
        return { data: fakePage2, meta: { total: 125 } };
      };

      const result = await fetchAllMatchingRequests(fetchPage, {
        search: "Acme",
        status: "Pending",
        priority: "",
        service_type: "Tax Filing",
        sort_by: "due_date",
        order: "asc",
      });

      assert.equal(result.length, 125);
      assert.equal(calls.length, 2);
      assert.deepEqual(calls[0], {
        search: "Acme",
        status: "Pending",
        priority: undefined,
        service_type: "Tax Filing",
        sort_by: "due_date",
        order: "asc",
        limit: 100,
        offset: 0,
      });
      assert.equal(calls[1].offset, 100);
    });
  });

  describe("downloadRequestsCsv", () => {
    it("creates a CSV Blob, triggers download link click, and revokes object URL", async () => {
      const originalDocument = globalThis.document;
      const originalCreateObjectURL = URL.createObjectURL;
      const originalRevokeObjectURL = URL.revokeObjectURL;

      let clicked = false;
      let appended = false;
      let removed = false;
      let capturedBlob = null;
      let revokedUrl = null;

      const fakeLink = {
        href: "",
        download: "",
        style: {},
        click() {
          clicked = true;
        },
      };

      globalThis.document = {
        createElement(tag) {
          assert.equal(tag, "a");
          return fakeLink;
        },
        body: {
          appendChild(node) {
            assert.equal(node, fakeLink);
            appended = true;
          },
          removeChild(node) {
            assert.equal(node, fakeLink);
            removed = true;
          },
        },
      };

      URL.createObjectURL = (blob) => {
        capturedBlob = blob;
        return "blob:test-csv-url";
      };
      URL.revokeObjectURL = (url) => {
        revokedUrl = url;
      };

      try {
        downloadRequestsCsv(
          [
            {
              id: "SERVICE-00000001",
              client_name: "Test Client",
              email: "test@example.com",
              company_name: "Test Co",
              service_type: "Payroll",
              priority: "Low",
              status: "Completed",
              due_date: "2026-12-31",
              description: "Payroll run",
              created_at: "2026-12-01T00:00:00.000Z",
              updated_at: "2026-12-01T00:00:00.000Z",
            },
          ],
          "test-export.csv"
        );

        assert.equal(appended, true);
        assert.equal(clicked, true);
        assert.equal(removed, true);
        assert.equal(fakeLink.href, "blob:test-csv-url");
        assert.equal(fakeLink.download, "test-export.csv");
        assert.equal(revokedUrl, "blob:test-csv-url");
        assert.ok(capturedBlob instanceof Blob);
        const text = await capturedBlob.text();
        assert.ok(text.includes("SERVICE-00000001,Test Client"));
      } finally {
        globalThis.document = originalDocument;
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
      }
    });
  });
});
