#!/usr/bin/env python3
"""
Analyses Duplicate_Invoice_Details.XLSX → webapp/model/data/vdic_analysis.json
Run from project root: python3 scripts/analyze_vdic_data.py
"""

import pandas as pd
import json, os, sys
from datetime import datetime

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
INPUT_FILE   = os.path.join(PROJECT_ROOT, "webapp", "model", "data", "Duplicate_Invoice_Details.XLSX")
OUTPUT_FILE  = os.path.join(PROJECT_ROOT, "webapp", "model", "data", "vdic_analysis.json")


def inr(v):
    v = abs(float(v))
    if v >= 1e7:  return f"₹{v/1e7:.2f} Cr"
    if v >= 1e5:  return f"₹{v/1e5:.2f} L"
    if v >= 1000: return f"₹{v:,.0f}"
    return f"₹{v:.2f}"


def analyze():
    if not os.path.exists(INPUT_FILE):
        print(f"ERROR: {INPUT_FILE} not found.")
        sys.exit(1)

    print(f"Reading: {INPUT_FILE}")
    df = pd.read_excel(INPUT_FILE)
    print(f"Data: {len(df)} rows × {len(df.columns)} columns\n")

    # ── Numeric fix ──
    for c in ["Amount DC", "Amount LC", "Match%"]:
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0)

    # ── Clearing Doc: clean boolean mask ──────────────────────────────
    # Convert to string, strip, exclude blanks/nan/0
    clearing_clean = df["Clearing Doc"].apply(
        lambda x: str(x).strip() not in ["", "nan", "NaT", "None", "0", "0.0"]
        if pd.notna(x) else False
    )

    insights = []

    total_records    = len(df)
    originals        = df[df["Match Type"] == "Original"]
    duplicates       = df[df["Match Type"] == "Duplicate"]

    orig_cnt         = len(originals)
    dup_cnt          = len(duplicates)
    unique_match_ids = int(df["Match ID"].nunique())
    unique_vendors   = int(df["Vendor code"].nunique())

    # Amounts are negative (credit entries) — use abs for display
    total_amt        = abs(float(df["Amount DC"].sum()))
    dup_amt          = abs(float(duplicates["Amount DC"].sum()))
    orig_amt         = abs(float(originals["Amount DC"].sum()))

    dup_pct_cnt      = dup_cnt / total_records * 100 if total_records else 0
    dup_pct_amt      = dup_amt / total_amt * 100 if total_amt else 0

    # Match% bands among duplicates
    perfect_100      = int((duplicates["Match%"] >= 100).sum())
    high_90_99       = int(((duplicates["Match%"] >= 90) & (duplicates["Match%"] < 100)).sum())
    med_70_89        = int(((duplicates["Match%"] >= 70) & (duplicates["Match%"] < 90)).sum())
    low_lt70         = int((duplicates["Match%"] < 70).sum())

    # Version-Duplicate max
    max_dup_ver      = int(pd.to_numeric(df["Version-Duplicate"], errors="coerce").max() or 0)

    # Cleared vs open (FIX: two separate scalar calculations, no & on Series+int)
    cleared_cnt      = int(clearing_clean.sum())
    open_cnt         = total_records - cleared_cnt

    # Duplicates that are already cleared
    dup_clearing_mask = duplicates["Clearing Doc"].apply(
        lambda x: str(x).strip() not in ["", "nan", "NaT", "None", "0", "0.0"]
        if pd.notna(x) else False
    )
    dup_cleared_cnt  = int(dup_clearing_mask.sum())
    dup_cleared_amt  = abs(float(duplicates.loc[dup_clearing_mask, "Amount DC"].sum()))

    # ── INSIGHT 1: Overall duplicate exposure ──────────────────────────
    sev = "critical" if dup_pct_amt >= 60 else "warning" if dup_pct_amt >= 30 else "info"
    insights.append({
        "severity": sev,
        "text": (
            f"{dup_cnt} of {total_records} records ({dup_pct_cnt:.1f}%) are flagged as "
            f"Duplicates across {unique_match_ids} match groups. "
            f"Duplicate amount exposure is {inr(dup_amt)} ({dup_pct_amt:.1f}% of total "
            f"register value {inr(total_amt)}). "
            f"{'Immediate payment block and investigation required before next payment run.'if sev == 'critical' else 'Review and block duplicates before the next payment run.'}"
        )
    })

    # ── INSIGHT 2: Perfect 100% matches ───────────────────────────────
    if perfect_100 > 0:
        p100_amt = abs(float(duplicates[duplicates["Match%"] >= 100]["Amount DC"].sum()))
        insights.append({
            "severity": "critical",
            "text": (
                f"{perfect_100} duplicate invoice(s) are a 100% match to their originals "
                f"(amount: {inr(p100_amt)}). "
                f"These are confirmed duplicate payments with no ambiguity — "
                f"reverse or block in SAP immediately to prevent double payment."
            )
        })

    # ── INSIGHT 3: Near-perfect 90–99% matches ────────────────────────
    if high_90_99 > 0:
        h_amt = abs(float(
            duplicates[(duplicates["Match%"] >= 90) & (duplicates["Match%"] < 100)]["Amount DC"].sum()
        ))
        insights.append({
            "severity": "critical",
            "text": (
                f"{high_90_99} duplicates have a 90–99% match score (amount: {inr(h_amt)}). "
                f"Near-certain re-submissions of the same invoice with minor field differences "
                f"(date or reference). Apply payment block and verify against original before AP processing."
            )
        })

    # ── INSIGHT 4: Medium band 70–89% ─────────────────────────────────
    if med_70_89 > 0:
        m_amt = abs(float(
            duplicates[(duplicates["Match%"] >= 70) & (duplicates["Match%"] < 90)]["Amount DC"].sum()
        ))
        insights.append({
            "severity": "warning",
            "text": (
                f"{med_70_89} duplicates fall in the 70–89% match band (amount: {inr(m_amt)}). "
                f"May be partial re-invoicing or amended invoices. "
                f"Cross-check vendor invoice numbers and posting dates against originals before releasing payment."
            )
        })

    # ── INSIGHT 5: Low band below 70% ─────────────────────────────────
    if low_lt70 > 0:
        l_amt = abs(float(duplicates[duplicates["Match%"] < 70]["Amount DC"].sum()))
        insights.append({
            "severity": "info",
            "text": (
                f"{low_lt70} duplicates are below 70% match (amount: {inr(l_amt)}). "
                f"These may be false positives from the duplicate detection algorithm. "
                f"Investigate individually — prioritise where vendor invoice numbers overlap."
            )
        })

    # ── INSIGHT 6: Duplicate version depth ────────────────────────────
    if max_dup_ver >= 4:
        insights.append({
            "severity": "warning",
            "text": (
                f"The highest Version-Duplicate value is {max_dup_ver}, meaning at least one "
                f"original invoice has {max_dup_ver} suspected duplicate entries. "
                f"Repeated submissions indicate a systemic issue — check vendor EDI feeds, "
                f"GR re-processing, or manual re-entry workflows."
            )
        })

    # ── INSIGHT 7: Vendor concentration ───────────────────────────────
    if unique_vendors == 1:
        vname = str(df["Vendor Name"].dropna().iloc[0]) if "Vendor Name" in df.columns and len(df) > 0 else "this vendor"
        insights.append({
            "severity": "warning",
            "text": (
                f"All {total_records} records belong to a single vendor: {vname}. "
                f"The entire duplicate exposure of {inr(dup_amt)} is concentrated here. "
                f"Engage the vendor to reconcile their invoice register against SAP postings "
                f"and identify the root cause of re-submissions."
            )
        })
    else:
        insights.append({
            "severity": "info",
            "text": (
                f"Duplicates span {unique_vendors} vendors. "
                f"Prioritise vendors with the highest duplicate amounts for immediate outreach."
            )
        })

    # ── INSIGHT 8: Already-cleared duplicates ─────────────────────────
    if dup_cleared_cnt > 0:
        insights.append({
            "severity": "critical",
            "text": (
                f"ALERT: {dup_cleared_cnt} duplicate invoice(s) already carry a Clearing Document "
                f"(amount: {inr(dup_cleared_amt)}), indicating payment may already have been made. "
                f"Initiate vendor debit note recovery immediately and notify the Finance Controller."
            )
        })
    else:
        insights.append({
            "severity": "info",
            "text": (
                f"All {dup_cnt} duplicate records are currently uncleared (no Clearing Document). "
                f"Payment blocks can still be applied proactively — no recovery action needed yet."
            )
        })

    # ── INSIGHT 9: AP process recommendation ──────────────────────────
    insights.append({
        "severity": "info",
        "text": (
            f"Recommendation: Exclude all Duplicate Document Numbers from the next F110 payment run. "
            f"Enable 'Check for Duplicate Invoices' in vendor master (LFB1-REPRF) to block "
            f"re-entry at posting point and reduce future duplicate detection workload."
        )
    })

    # ── Assemble output ────────────────────────────────────────────────
    metrics = {
        "totalRecords":             total_records,
        "originalCount":            orig_cnt,
        "duplicateCount":           dup_cnt,
        "uniqueMatchGroups":        unique_match_ids,
        "uniqueVendors":            unique_vendors,
        "totalAmount":              round(total_amt, 2),
        "duplicateAmount":          round(dup_amt, 2),
        "originalAmount":           round(orig_amt, 2),
        "perfect100Matches":        perfect_100,
        "high90to99Matches":        high_90_99,
        "med70to89Matches":         med_70_89,
        "lowBelow70Matches":        low_lt70,
        "maxDuplicateVersion":      max_dup_ver,
        "clearedCount":             cleared_cnt,
        "openCount":                open_cnt,
        "dupAlreadyCleared":        dup_cleared_cnt,
        "totalAmountFormatted":     inr(total_amt),
        "duplicateAmountFormatted": inr(dup_amt),
        "originalAmountFormatted":  inr(orig_amt),
        "duplicatePctCount":        round(dup_pct_cnt, 1),
        "duplicatePctAmount":       round(dup_pct_amt, 1),
    }

    output = {
        "generatedAt": datetime.now().strftime("%d %b %Y, %H:%M:%S"),
        "metrics":     metrics,
        "insights":    insights
    }

    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Analysis complete → {OUTPUT_FILE}")
    print(f"Insights generated: {len(insights)}")
    print(f"\nKey Metrics:")
    print(f"  Total Records      : {total_records}")
    print(f"  Originals          : {orig_cnt}")
    print(f"  Duplicates         : {dup_cnt} ({dup_pct_cnt:.1f}%)")
    print(f"  Total Amount       : {inr(total_amt)}")
    print(f"  Duplicate Amount   : {inr(dup_amt)} ({dup_pct_amt:.1f}%)")
    print(f"  100% Matches       : {perfect_100}")
    print(f"  Already Cleared    : {dup_cleared_cnt} duplicate docs")
    print(f"  Match Groups       : {unique_match_ids}")


if __name__ == "__main__":
    analyze()