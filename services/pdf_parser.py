"""PDF bank statement parser using pdfplumber."""

from typing import List, Optional
import pdfplumber
import io


def parse_pdf_statement(file_bytes: bytes) -> List[dict]:
    """
    Parse PDF bank statement using pdfplumber.
    Extracts tables and converts to transaction format.

    Expected table format:
    | Date | Description | Debit | Credit | Balance |

    Returns list of transaction dicts with keys:
    - txn_date (YYYY-MM-DD)
    - description
    - debit (in rupees, or None)
    - credit (in rupees, or None)
    - balance (in rupees, or None)
    """
    rows = []

    try:
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            # Iterate through all pages
            for page_num, page in enumerate(pdf.pages):
                tables = page.extract_tables()

                if not tables:
                    continue

                # Process each table on the page
                for table in tables:
                    rows.extend(_process_table(table))

        if not rows:
            raise ValueError("No transaction table found in PDF")

        return rows

    except Exception as e:
        raise ValueError(f"PDF parsing error: {str(e)}")


def _process_table(table: List[List[str]]) -> List[dict]:
    """
    Process a single table extracted from PDF.
    Detects column headers and extracts transactions.
    """
    if not table or len(table) < 2:
        return []

    # First row is header
    header = table[0]
    rows = []

    # Normalize header - find column indices
    header_lower = [str(h).lower().strip() if h else '' for h in header]

    date_idx = _find_column_index(header_lower, ['date', 'transaction date', 'txn date'])
    desc_idx = _find_column_index(header_lower, ['description', 'narration', 'particulars', 'details'])
    debit_idx = _find_column_index(header_lower, ['debit', 'withdraw', 'dr'])
    credit_idx = _find_column_index(header_lower, ['credit', 'deposit', 'cr'])
    balance_idx = _find_column_index(header_lower, ['balance', 'closing balance', 'bal'])

    # Must have at least date and one amount column
    if date_idx is None or (debit_idx is None and credit_idx is None):
        return []

    # Process data rows
    for row in table[1:]:
        if not any(row):  # Skip empty rows
            continue

        txn_date = _safe_get(row, date_idx, '').strip() if date_idx is not None else None
        description = _safe_get(row, desc_idx, '').strip() if desc_idx is not None else None
        debit = _safe_get(row, debit_idx, '').strip() if debit_idx is not None else None
        credit = _safe_get(row, credit_idx, '').strip() if credit_idx is not None else None
        balance = _safe_get(row, balance_idx, '').strip() if balance_idx is not None else None

        # Skip rows with no date
        if not txn_date:
            continue

        # Parse amounts
        debit = _parse_amount(debit)
        credit = _parse_amount(credit)
        balance = _parse_amount(balance)

        rows.append({
            "txn_date": txn_date,
            "description": description or "N/A",
            "debit": debit,
            "credit": credit,
            "balance": balance
        })

    return rows


def _find_column_index(header: List[str], keywords: List[str]) -> Optional[int]:
    """Find column index by matching keywords in header."""
    for i, cell in enumerate(header):
        for keyword in keywords:
            if keyword in cell:
                return i
    return None


def _safe_get(row: List, index: Optional[int], default: str = '') -> str:
    """Safely get value from row by index."""
    if index is None or index >= len(row):
        return default
    val = row[index]
    return str(val).strip() if val else default


def _parse_amount(val: str) -> Optional[int]:
    """
    Parse amount string to paise (integer).
    Handles: 1000, 1,000, 1L, 1 Lakh, 1Cr, 1 Crore, etc.
    Returns None if empty or zero.
    """
    if not val:
        return None

    try:
        # Remove spaces and convert to lowercase for processing
        cleaned = val.replace(' ', '').lower().strip()

        # Handle Lakh notation (L)
        if 'l' in cleaned and 'cr' not in cleaned:
            cleaned = cleaned.replace('l', '')
            amount = float(cleaned) * 100000  # 1 Lakh = 100,000
        # Handle Crore notation (Cr)
        elif 'cr' in cleaned:
            cleaned = cleaned.replace('cr', '')
            amount = float(cleaned) * 10000000  # 1 Crore = 10,000,000
        else:
            # Remove common symbols
            cleaned = cleaned.replace('₹', '').replace('rs', '').replace(',', '')
            amount = float(cleaned)

        # Convert to paise (multiply by 100)
        amount_paise = int(amount * 100)
        return amount_paise if amount_paise != 0 else None

    except (ValueError, AttributeError):
        return None
