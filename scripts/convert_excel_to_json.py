#!/usr/bin/env python3
"""
Converts Duplicate_Invoice_Details.XLSX → webapp/model/data/vdic_data.json
Run from project root: python3 scripts/convert_excel_to_json.py
"""

import pandas as pd
import json, os, sys

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
INPUT_FILE   = os.path.join(PROJECT_ROOT, "webapp", "model", "data", "Duplicate_Invoice_Details.XLSX")
OUTPUT_FILE  = os.path.join(PROJECT_ROOT, "webapp", "model", "data", "vdic_data.json")

def convert():
    if not os.path.exists(INPUT_FILE):
        print(f"ERROR: File not found → {INPUT_FILE}")
        sys.exit(1)

    print(f"Reading: {INPUT_FILE}")
    df = pd.read_excel(INPUT_FILE)
    print(f"Loaded {len(df)} rows × {len(df.columns)} columns")

    # ── Date columns → ISO string ──
    date_cols = ["Doc Date", "Clearing Date", "Due Date", "Change Date", "Run Date", "Created On"]
    for col in date_cols:
        if col in df.columns:
            df[col] = pd.to_datetime(df[col], errors="coerce").dt.strftime("%Y-%m-%d")
            df[col] = df[col].fillna("")

    # ── Numeric ID columns → clean string (strip .0) ──
    id_cols = ["Document No", "Clearing Doc", "Vendor code", "Match ID",
               "Company Code", "Fiscal Year", "Posting Key", "Assignment",
               "Run By", "Created By", "Version-Duplicate"]
    for col in id_cols:
        if col in df.columns:
            df[col] = df[col].apply(
                lambda x: str(int(x)) if pd.notna(x) and str(x).replace(".", "").lstrip("-").isdigit()
                else (str(x) if pd.notna(x) else "")
            )

    # ── Fill remaining NaN ──
    for col in df.columns:
        if df[col].dtype in ["float64", "int64"]:
            df[col] = df[col].fillna(0)
        else:
            df[col] = df[col].fillna("")

    records = df.to_dict(orient="records")
    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump({"data": records}, f, ensure_ascii=False, default=str)

    size_kb = os.path.getsize(OUTPUT_FILE) / 1024
    print(f"\nDone! → {OUTPUT_FILE}")
    print(f"Records: {len(records):,}  |  File: {size_kb:.1f} KB")

if __name__ == "__main__":
    convert()