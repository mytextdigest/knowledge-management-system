import sys
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tests_data import T, REQS, OWN, SHARED
T = sorted(T, key=lambda x: (int(x["req"][1:]), int(x["id"].split("-")[1])))
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.utils import get_column_letter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "EKP_E2E_Test_Plan_11_30_2026.xlsx")
# Preserve tester evidence and bug entries when rebuilding from generator data.
previous = load_workbook(OUT) if os.path.exists(OUT) else None
F = "Calibri"
NAVY = "1F3864"; TEAL = "2E75B6"; GREY = "F2F2F2"
thin = Side(style="thin", color="BFBFBF"); BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
H_FONT = Font(name=F, bold=True, color="FFFFFF", size=11)
H_FILL = PatternFill("solid", fgColor=NAVY)
TRACK_FILL = PatternFill("solid", fgColor="375623")
WRAP = Alignment(wrap_text=True, vertical="top")
BODY = Font(name=F, size=10)
STATUS = ["Not run", "Pass", "Fail", "Blocked"]
SEV = ["Critical", "High", "Medium", "Low"]

wb = Workbook()

# ---------------- Read Me ----------------
rm = wb.active; rm.title = "Read Me"
rm.column_dimensions["A"].width = 4; rm.column_dimensions["B"].width = 30; rm.column_dimensions["C"].width = 110
rows = [
 ("title", "KMS / NYPA EKP: End-to-End Test Plan and Tracker"),
 ("sub", "Prepared 30 Nov 2026, updated 1 Dec 2026 for Phase 3 (four testers, everyone runs every test). Covers the 25 NYPA EKP requirements merged to dev; new requirements are added as they merge."),
 ("gap", ""),
 ("h", "How this workbook works"),
 ("kv", "One workbook, one row per test", "Each row on the Test Cases tab holds the instructions (blue headers) and each tester's results (one coloured block per tester). Read across the row, do the steps, fill in YOUR block only."),
 ("kv", "Test ID", "Built from the NYPA requirement number, e.g. E22-03 = third test of requirement E22. Use it in bug reports and messages."),
 ("kv", "Tabs", "Read Me (this page) · Test Cases (do the tests here) · Requirements (live progress per requirement) · Bugs (log each bug once, link it from the test row)."),
 ("kv", "No role split", "Everyone tests independently in their own test org. You create the extra accounts you need yourself (see Setup). Nobody has to wait for anyone else, except the tests marked \"Shared NGI org\" (booked slots)."),
 ("kv", "Everyone runs every test", "Tanzeela, Azizur, Simran and Sandeep each run ALL tests, so every cycle is a full regression. The Overall column is Pass only when all four pass, Fail if anyone fails, Blocked if anyone is blocked, In progress while some results are missing."),
 ("kv", "Test cycles", "TC-1 Tue 1–Fri 4 Dec (all existing tests) · TC-2 Sat 5–Mon 7 · TC-3 Wed 9–Thu 10 · TC-4 Fri 11–Sat 12 · TC-5 Mon 14–Tue 15 noon · TC-6 Thu 17–Sat 19 Dec (final regression). New tests are added to this tab as features merge. Details: docs/ekp/phase3/PHASE3_TESTING.md."),
 ("gap", ""),
 ("h", "Filling in your results"),
 ("kv", "Status", "Not run → Pass / Fail / Blocked (dropdown). Blocked = you could not run it (missing setup, an earlier step failed, or no button exists). Say why in \"What happened\"."),
 ("kv", "What happened / notes", "For Fail or Blocked: what you clicked, what you expected, what you saw. For Pass a short note is enough."),
 ("kv", "Bug ID", "For every Fail, add a row on the Bugs tab (BUG-001, BUG-002 …) and put that ID here. One bug can be linked from several tests."),
 ("kv", "Evidence", "Paste a link to a screenshot or screen recording (e.g. a shared drive link) in your Notes cell."),
 ("kv", "Date tested", "The day you ran it. If you re-test after a fix, update the date and status and add a note."),
 ("gap", ""),
 ("h", "Setup (do once, in your own test org)"),
 ("kv", "S1. Your admin account", "Sign up with your own email and create a test org named \"QA-<your name>\". You become its Super Admin. In the tests this account is called Admin. If onboarding stops at billing, ask Johurul."),
 ("kv", "S2. Departments", "Org Settings → Departments: create Engineering and Finance. Make Admin a department admin of Engineering."),
 ("kv", "S3. Your second account (Member)", "Use a second email address you own. Org Settings → Members: invite it as Employee and add it to Engineering only (not Finance). Accept the invite. In the tests this account is called Member."),
 ("kv", "S4. Optional guest account", "A third email invited as Guest, if you want to check read-only behaviour."),
 ("kv", "S5. Baseline documents", "As Admin, Knowledge Repository → Upload Document: employee-onboarding-guide.txt, lockout-tagout-procedure.txt and transformer-maintenance-manual.pdf into Engineering; finance-capital-plan.txt into Finance. Wait until all show as processed."),
 ("kv", "S6. One browser per account", "Use a separate Chrome profile or an Incognito window for each account. Otherwise you will end up signed in as the wrong person."),
 ("kv", "S7. Settings you change", "Some tests change Org Settings → Governance values. Write down the old value first and set it back at the end of the test."),
 ("gap", ""),
 ("h", "Test files"),
 ("kv", "Where", "docs/ekp/qa/test-data/ (ask Johurul for a zip). The \"Test files\" column names the file each test needs. Code words in the files (PELICAN, MARIGOLD, BLUEJAY, ORIOLE, FALCON) make it easy to tell whether a document was found."),
 ("kv", "Your own recording", "E11-04 needs a 1–2 minute voice memo recorded on your phone (m4a or mp3) with a made-up fact in it. E1-10 uses test-logo.png, test-logo-too-big.png and test-logo.svg (all in test-data)."),
 ("gap", ""),
 ("h", "Tests that need the shared NGI org"),
 ("kv", "Which", "E12-01, E12-02, E16-04, E23-06 and E32-01 to E32-04 need the Microsoft test tenant, SharePoint sites and the ServiceNow test instance. They change shared sharing settings, so book a slot with Johurul and run them one person at a time. Full instructions: docs/ekp/phase1/WS_A_TEST_MANUAL.md."),
 ("kv", "Multi-day tests", "E25-01, E25-02, E25-03, E26-01 and E10-03 need documents or reviews at least a day old. Start them on day 1 and finish them later."),
 ("gap", ""),
 ("h", "Not in this round"),
 ("kv", "Still being built", "E3, E4, E30 and A5 (PRs #44 and #45) are added in TC-2. E10 (F1-M1) is in this workbook for TC-3. E5 (F2-M1) and E1 (F1-M2, landing page and branding) are in this workbook; E1 is tested from TC-5. E2 Content Server connector waits for the award."),
]
r = 1
for row in rows:
    kind = row[0]
    if kind == "title":
        c = rm.cell(r, 2, row[1]); c.font = Font(name=F, bold=True, size=18, color=NAVY)
    elif kind == "sub":
        c = rm.cell(r, 2, row[1]); c.font = Font(name=F, italic=True, size=10, color="595959")
    elif kind == "h":
        rm.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
        c = rm.cell(r, 2, row[1]); c.font = Font(name=F, bold=True, size=12, color="FFFFFF"); c.fill = PatternFill("solid", fgColor=TEAL)
    elif kind == "kv":
        a = rm.cell(r, 2, row[1]); a.font = Font(name=F, bold=True, size=10); a.alignment = WRAP; a.border = BORDER
        b = rm.cell(r, 3, row[2]); b.font = BODY; b.alignment = WRAP; b.border = BORDER
        rm.row_dimensions[r].height = max(18, 15 * (len(row[2]) // 105 + 1))
    r += 1
rm.sheet_view.showGridLines = False

# ---------------- Test Cases ----------------
ws = wb.create_sheet("Test Cases")
TESTERS = [("Tanzeela", "375623"), ("Azizur", "7030A0"), ("Simran", "C55A11"), ("Sandeep", "2F5597")]
# Each tester has 4 result columns starting at column L (index 11).
RESULT_SPAN = slice(11, 11 + 4 * len(TESTERS))
previous_results = {row[0]: row[RESULT_SPAN] for row in list(previous["Test Cases"].values)[1:]} if previous else {}
cols = [("Test ID", 9), ("NYPA Req", 8), ("Area", 12), ("Test", 30), ("Where", 14), ("Accounts", 13),
        ("Before you start", 32), ("Steps (click path)", 62), ("Expected result", 48), ("Test files", 22), ("Overall", 11)]
fills = [H_FILL] * 10 + [PatternFill("solid", fgColor="404040")]
for name, col in TESTERS:
    for sub, wdt in [("Status", 11), ("Date tested", 11), ("Notes / evidence", 34), ("Bug ID", 9)]:
        cols.append((f"{name}: {sub}", wdt)); fills.append(PatternFill("solid", fgColor=col))
for i, (name, wdt) in enumerate(cols, 1):
    c = ws.cell(1, i, name); c.font = H_FONT; c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center"); c.border = BORDER
    c.fill = fills[i - 1]
    ws.column_dimensions[get_column_letter(i)].width = wdt
ws.row_dimensions[1].height = 36
shared_fill = PatternFill("solid", fgColor="FFF2CC")
STATUS_COLS = [12 + 4 * k for k in range(len(TESTERS))]
for n, tc in enumerate(T, 2):
    sc = [f"{get_column_letter(c)}{n}" for c in STATUS_COLS]
    cnt = lambda v: "+".join(f'({x}="{v}")' for x in sc)
    overall = f'=IF({cnt("Fail")}>0,"Fail",IF({cnt("Blocked")}>0,"Blocked",IF({cnt("Pass")}={len(TESTERS)},"Pass",IF({cnt("Pass")}>0,"In progress","Not run"))))'
    vals = [tc["id"], tc["req"], tc["area"], tc["title"], tc["where"], tc["accounts"], tc["before"], tc["steps"], tc["expected"], tc["files"], overall]
    vals += list(previous_results.get(tc["id"], ["Not run", None, "", ""] * len(TESTERS)))
    for i, v in enumerate(vals, 1):
        c = ws.cell(n, i, v); c.font = BODY; c.alignment = WRAP; c.border = BORDER
    ws.cell(n, 1).font = Font(name=F, size=10, bold=True)
    ws.cell(n, 4).font = Font(name=F, size=10, bold=True)
    ws.cell(n, 11).font = Font(name=F, size=10, bold=True); ws.cell(n, 11).alignment = Alignment(horizontal="center", vertical="top")
    if tc["where"] == SHARED:
        ws.cell(n, 5).fill = shared_fill
    for c in STATUS_COLS:
        ws.cell(n, c + 1).number_format = "dd mmm yyyy"
    lines = max(tc["steps"].count("\n") + 1 + len(tc["steps"]) // 70, len(tc["expected"]) // 55 + 1, len(tc["before"]) // 38 + 1)
    ws.row_dimensions[n].height = min(400, max(45, 13.5 * lines))
last = len(T) + 1
dv = DataValidation(type="list", formula1='"' + ",".join(STATUS) + '"', allow_blank=False)
ws.add_data_validation(dv)
dvd = DataValidation(type="date", operator="greaterThan", formula1="DATE(2026,1,1)", allow_blank=True)
ws.add_data_validation(dvd)
colors = {"Pass": "C6EFCE", "Fail": "FFC7CE", "Blocked": "FFEB9C", "Not run": "EDEDED", "In progress": "DDEBF7"}
for c in STATUS_COLS + [11]:
    L = get_column_letter(c)
    if c != 11:
        dv.add(f"{L}2:{L}{last}"); D = get_column_letter(c + 1); dvd.add(f"{D}2:{D}{last}")
    for s_, col in colors.items():
        ws.conditional_formatting.add(f"{L}2:{L}{last}", CellIsRule(operator="equal", formula=[f'"{s_}"'], fill=PatternFill("solid", fgColor=col)))
ws.freeze_panes = "E2"
ws.auto_filter.ref = f"A1:{get_column_letter(len(cols))}{last}"
ws.sheet_view.zoomScale = 90

# ---------------- Requirements ----------------
rq = wb.create_sheet("Requirements")
rq["A1"] = "Progress by NYPA requirement (updates from the Test Cases tab)"; rq["A1"].font = Font(name=F, bold=True, size=14, color=NAVY)
hdr = ["NYPA Req", "Requirement", "Tests", "Pass (all 4)", "Fail", "Blocked", "Not finished", "% passed", "Verified?"]
widths = [10, 52, 8, 8, 8, 9, 9, 10, 22]
HR = 3
for i, (h, wdt) in enumerate(zip(hdr, widths), 1):
    c = rq.cell(HR, i, h); c.font = H_FONT; c.fill = H_FILL; c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True); c.border = BORDER
    rq.column_dimensions[get_column_letter(i)].width = wdt
TC = "'Test Cases'!"
for k, (req, name) in enumerate(REQS):
    r = HR + 1 + k
    rq.cell(r, 1, req); rq.cell(r, 2, name)
    rq.cell(r, 3, f'=COUNTIF({TC}$B$2:$B${last},A{r})')
    for j, s_ in enumerate(["Pass", "Fail", "Blocked"]):
        rq.cell(r, 4 + j, f'=COUNTIFS({TC}$B$2:$B${last},$A{r},{TC}$K$2:$K${last},"{s_}")')
    rq.cell(r, 7, f'=C{r}-D{r}-E{r}-F{r}')
    rq.cell(r, 8, f'=IF(C{r}=0,0,D{r}/C{r})'); rq.cell(r, 8).number_format = "0%"
    rq.cell(r, 9, f'=IF(C{r}=0,"",IF(D{r}=C{r},"Yes",IF(E{r}>0,"No: failing test",IF(F{r}>0,"No: blocked test","Not yet"))))')
    for i in range(1, 10):
        c = rq.cell(r, i); c.font = BODY; c.border = BORDER
        c.alignment = Alignment(vertical="center", horizontal="left" if i <= 2 else "center")
first, lastr = HR + 1, HR + len(REQS)
tot = lastr + 1
rq.cell(tot, 1, "Total"); rq.cell(tot, 2, f'=COUNTA(A{first}:A{lastr})&" requirements"')
for i in range(3, 8):
    L = get_column_letter(i); rq.cell(tot, i, f"=SUM({L}{first}:{L}{lastr})")
rq.cell(tot, 8, f"=IF(C{tot}=0,0,D{tot}/C{tot})"); rq.cell(tot, 8).number_format = "0%"
rq.cell(tot, 9, f'=COUNTIF(I{first}:I{lastr},"Yes")&" of "&COUNTA(A{first}:A{lastr})&" verified"')
for i in range(1, 10):
    c = rq.cell(tot, i); c.font = Font(name=F, bold=True, size=10); c.fill = PatternFill("solid", fgColor=GREY); c.border = BORDER
    c.alignment = Alignment(horizontal="left" if i <= 2 else "center")
rq.conditional_formatting.add(f"I{first}:I{lastr}", CellIsRule(operator="equal", formula=['"Yes"'], fill=PatternFill("solid", fgColor="C6EFCE")))
rq.conditional_formatting.add(f"I{first}:I{lastr}", FormulaRule(formula=[f'LEFT(I{first},2)="No"'], fill=PatternFill("solid", fgColor="FFC7CE")))
note = tot + 2
rq.cell(note, 1, "A requirement counts as verified only when every one of its tests is Pass for all four testers (Overall = Pass). Shared NGI org tests count the same as the rest.").font = Font(name=F, italic=True, size=9, color="595959")
rq.freeze_panes = f"A{HR+1}"

# ---------------- Bugs ----------------
bg = wb.create_sheet("Bugs")
bh = [("Bug ID", 10), ("Test ID(s)", 12), ("Found by", 13), ("Date found", 12), ("Severity", 10), ("Summary", 40), ("Steps to reproduce", 50),
      ("Expected", 30), ("Actual", 30), ("Evidence link", 22), ("Bug status", 12), ("Fixed in (PR)", 12), ("Re-tested by / date", 18)]
for i, (h, wdt) in enumerate(bh, 1):
    c = bg.cell(1, i, h); c.font = H_FONT; c.fill = PatternFill("solid", fgColor="C00000"); c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True); c.border = BORDER
    bg.column_dimensions[get_column_letter(i)].width = wdt
for r in range(2, 102):
    bg.cell(r, 1, f"BUG-{r-1:03d}").font = Font(name=F, size=10, color="808080")
    for i in range(1, 14):
        c = bg.cell(r, i); c.border = BORDER; c.alignment = WRAP
        if i > 1: c.font = BODY
    bg.cell(r, 4).number_format = "dd mmm yyyy"
dvs = DataValidation(type="list", formula1='"' + ",".join(SEV) + '"', allow_blank=True); bg.add_data_validation(dvs); dvs.add("E2:E101")
dvb = DataValidation(type="list", formula1='"Open,In progress,Fixed,Re-tested OK,Won\'t fix"', allow_blank=True); bg.add_data_validation(dvb); dvb.add("K2:K101")
bg.freeze_panes = "B2"; bg.auto_filter.ref = "A1:M101"
sev_col = {"Critical": "FF9999", "High": "FFC7CE", "Medium": "FFEB9C", "Low": "DDEBF7"}
for s, col in sev_col.items():
    bg.conditional_formatting.add("E2:E101", CellIsRule(operator="equal", formula=[f'"{s}"'], fill=PatternFill("solid", fgColor=col)))
bg["O1"] = "Severity guide"; bg["O1"].font = Font(name=F, bold=True, size=10)
for i, txt in enumerate(["Critical: someone sees a document they shouldn't, data is lost, or a whole feature is unusable.",
                         "High: a requirement can't be met as written; no workaround.",
                         "Medium: works, but wrong in part or confusing; there is a workaround.",
                         "Low: cosmetic, wording, layout."], 2):
    c = bg.cell(i, 15, txt); c.font = Font(name=F, size=9); c.alignment = WRAP
bg.column_dimensions["O"].width = 48

wb.move_sheet("Requirements", offset=-1)  # order: Read Me, Requirements? keep Test Cases second
wb._sheets = [wb["Read Me"], wb["Test Cases"], wb["Requirements"], wb["Bugs"]]
wb.active = 1
for sh in wb.worksheets:
    sh.page_setup.orientation = "landscape"; sh.page_setup.fitToWidth = 1; sh.page_setup.fitToHeight = 0
    sh.sheet_properties.pageSetUpPr.fitToPage = True
wb["Test Cases"].print_title_rows = "1:1"
if previous:
    for row in previous["Bugs"].iter_rows(min_row=2, max_col=13):
        for cell in row:
            if cell.value is not None:
                bg.cell(cell.row, cell.column, cell.value)
wb.save(OUT)
print("saved", OUT, len(T), "tests")
