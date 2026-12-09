import os, re, subprocess, shutil
from pptx import Presentation
from pptx.util import Pt
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet

OUT = "/home/johurul/kms-ws/knowledge-management-system/docs/ekp/qa/test-data"
SRC_TTL = "/home/johurul/kms-ws/knowledge-management-system/scripts/ekp/p2/fixtures/m3-corpus/terms.ttl"
os.chdir(OUT)
w = lambda n, t: open(n, "w").write(t.strip() + "\n")

# --- Taxonomy v1 / v2 / CSV
ttl = open(SRC_TTL).read().replace('"M3 Evaluation Terms"@en', '"QA Test Taxonomy"@en')
w("taxonomy-v1.ttl", ttl)
v2 = ttl.replace('skos:prefLabel "Tree Trimming"@en', 'skos:prefLabel "Tree Pruning"@en')
v2 = "\n".join(l for l in v2.splitlines() if not l.startswith("ex:meter-reading "))
v2 += '\nex:substation-inspection a skos:Concept ; skos:inScheme ex:scheme ; skos:prefLabel "Substation Inspection"@en ; skos:altLabel "yard walkdown"@en ; skos:broader ex:asset-management .\n'
w("taxonomy-v2.ttl", v2)
w("taxonomy-sample.csv", """path,synonyms,definition
Asset Type,,Kinds of physical assets
Asset Type > Transformer,xfmr,Equipment that changes voltage
Asset Type > Transformer > Power Transformer,GSU;step-up transformer,Large transformer at a generating station
Asset Type > Transformer > Distribution Transformer,pole-top transformer,Transformer on the distribution network
Asset Type > Breaker,circuit breaker,Switching device that interrupts fault current
Asset Type > Breaker > SF6 Breaker,gas breaker,Breaker insulated with SF6 gas""")

# --- Text documents
w("lockout-tagout-procedure.txt", """Lockout Tagout Procedure for Hydro Turbine Maintenance

Purpose: this procedure explains how maintenance crews isolate hazardous energy before working on a turbine unit.
1. Notify the control room and the unit operator that the unit will be taken out of service.
2. Shut down the unit using the normal stop sequence and close the wicket gates.
3. Isolate every energy source: electrical breakers, hydraulic pressure, penstock water and stored mechanical energy.
4. Apply a personal lock and a danger tag to each isolation point. Each worker uses their own lock.
5. Verify zero energy by attempting a start from the local panel and by checking pressure gauges read zero.
6. Only after verification may the crew begin the turbine inspection.
Removing locks: each worker removes only their own lock after the job is complete and the area is clear.
Safety compliance: this procedure follows OSHA 1910.147 for the control of hazardous energy.""")
w("finance-capital-plan.txt", """Finance Department: Confidential Capital Plan (code word PELICAN)

The PELICAN capital reserve for next year is set at 4.2 million dollars.
This reserve covers emergency transformer replacement and unplanned outage costs.
Only the Finance department may see this plan. Approval rests with the Chief Financial Officer.""")
w("employee-onboarding-guide.txt", """Employee Onboarding Guide (code word MARIGOLD)

Week 1: collect your badge from Security at the main gate, complete the safety induction video and meet your buddy.
Week 2: shadow a senior engineer on two site visits and finish the cybersecurity awareness course.
Week 3: present a short summary of what you learned to your team lead.
The buddy program lasts 90 days. Your buddy is your first contact for questions about tools, systems and people.
IT accounts: request access to the asset management system through the service desk on day 1.""")
dup = """Storm Response Checklist

Before the storm: confirm crew rosters, stage poles and transformers at the regional yards, and test radios.
During the storm: open the incident command center, log every outage in the outage management system and prioritise hospitals and water plants.
After the storm: run damage assessment patrols, restore service by priority and file the mutual aid report within 5 days.
Contact the emergency response coordinator for any change to this checklist."""
w("storm-checklist-original.txt", dup)
w("storm-checklist-copy.txt", dup.replace("within 5 days", "within five days").replace("Storm Response Checklist", "Storm Response Checklist (copy)"))
w("link-check-report.txt", """Grid Reliability Quarterly Report

This report summarises interruption counts and feeder performance for the quarter.
Reference standard (working link): https://www.example.com/
Old vendor bulletin (this link is deliberately broken for testing): https://example.com/kms-qa-link-that-does-not-exist-2026
Reliability targets are unchanged from last year.""")
# E10 (F1-M1): disagrees with slide 7 of the substation deck (18 months), so
# conflict detection flags the pair and the answer's "Why this answer" shows it.
w("grounding-cluster-bulletin.txt", """Field Bulletin: Grounding Cluster Inspections

Effective immediately, grounding clusters must be inspected every 12 months, not every 18 months.
Replace any cluster with a cracked clamp before the next switching order.
Questions go to the substation safety team.""")
w("not-supported.exe", "This is not a real program. It is a text file named .exe to test that KMS refuses unsupported file types.")

# --- PPTX (10 slides, fact on slide 7)
prs = Presentation()
facts = {
 1: ("Substation Safety Training", "Annual refresher for field crews"),
 2: ("Agenda", "PPE, approach distances, grounding, switching, emergency contacts"),
 3: ("Personal Protective Equipment", "Arc-rated clothing, hard hat, safety glasses and insulated gloves are required inside the fence."),
 4: ("Approach Distances", "Keep the minimum approach distance for the voltage class at all times."),
 5: ("Switching Orders", "No switching without a written and verbally confirmed switching order."),
 6: ("Barriers and Signs", "Set up barriers and signs before any work inside the substation."),
 7: ("Grounding Clusters", "Code word BLUEJAY: grounding clusters must be inspected every 18 months and replaced if any clamp is cracked."),
 8: ("Emergency Contacts", "Call the system operator first, then the safety officer."),
 9: ("Incident Reporting", "Report every near miss within 24 hours."),
 10: ("Questions", "Contact the safety team with any questions."),
}
for i in range(1, 11):
    s = prs.slides.add_slide(prs.slide_layouts[1])
    s.shapes.title.text = facts[i][0]
    s.placeholders[1].text = facts[i][1]
    s.notes_slide.notes_text_frame.text = f"Speaker notes for slide {i}."
prs.save("substation-safety-deck.pptx")
subprocess.run(["soffice", "--headless", "--convert-to", "ppt", "--outdir", OUT, "substation-safety-deck.pptx"], capture_output=True, timeout=180)
if os.path.exists("substation-safety-deck.ppt"):
    shutil.move("substation-safety-deck.ppt", "legacy-format-deck.ppt")

# --- PDF (3 pages)
ss = getSampleStyleSheet()
doc = SimpleDocTemplate("transformer-maintenance-manual.pdf", pagesize=letter)
story = [Paragraph("Transformer Maintenance Manual", ss["Title"]),
         Paragraph("This manual describes routine maintenance for power transformers, including oil sampling and dissolved gas analysis.", ss["BodyText"]),
         Spacer(1, 12), Paragraph("Oil samples are taken every 12 months. Code word FALCON: a sample with acetylene above 2 ppm must be re-tested within 7 days.", ss["BodyText"]),
         PageBreak(), Paragraph("Section 2: Inspection", ss["Heading2"]),
         Paragraph("Inspect bushings, the cooling system, the conservator tank and the Buchholz relay at each visit.", ss["BodyText"]),
         PageBreak(), Paragraph("Section 3: Records", ss["Heading2"]),
         Paragraph("Record every inspection in the asset management system within 2 working days.", ss["BodyText"])]
doc.build(story)

# --- Nameplate image
img = Image.new("RGB", (1200, 700), (225, 225, 220))
d = ImageDraw.Draw(img)
fb = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"; fr = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
d.rectangle([30, 30, 1170, 670], outline=(60, 60, 60), width=8)
d.text((80, 70), "POWER TRANSFORMER", font=ImageFont.truetype(fb, 64), fill=(20, 20, 20))
lines = ["SERIAL NO.  TX-58214-QZ", "RATING  50 MVA   115 / 13.8 kV", "YEAR OF MANUFACTURE  1998", "COOLING  ONAN / ONAF", "OIL VOLUME  18,500 L"]
for i, t in enumerate(lines):
    d.text((80, 200 + i * 85), t, font=ImageFont.truetype(fr, 48), fill=(20, 20, 20))
img.save("transformer-nameplate.png")

# --- Recording + VTT (6 minutes, 3 topics)
cues = [
 ("00:00:05.000","00:00:40.000","Alex","Good morning everyone. This is the weekly operations sync. First topic is the budget."),
 ("00:00:40.000","00:01:30.000","Priya","The maintenance budget is on track. We have spent sixty percent with half the year left."),
 ("00:01:30.000","00:02:00.000","Alex","Thanks. Next topic is safety."),
 ("00:02:00.000","00:02:30.000","Sam","There were no recordable injuries this week."),
 ("00:02:34.000","00:03:10.000","Sam","Code word ORIOLE: the crane inspection at the north yard has moved to March 14."),
 ("00:03:10.000","00:04:00.000","Alex","Good. Last topic is the outage schedule."),
 ("00:04:00.000","00:05:00.000","Priya","Unit 3 goes offline for its planned outage on the first of next month for ten days."),
 ("00:05:00.000","00:05:50.000","Alex","That's everything. Same time next week."),
]
vtt = "WEBVTT\n\n" + "\n\n".join(f"{a} --> {b}\n<v {s}>{t}" for a, b, s, t in cues)
w("weekly-operations-sync.vtt", vtt)
subprocess.run(["ffmpeg","-y","-loglevel","error","-f","lavfi","-i","testsrc=size=320x240:rate=5","-f","lavfi","-i","sine=frequency=440:sample_rate=16000",
  "-t","360","-c:v","libx264","-preset","veryfast","-crf","35","-pix_fmt","yuv420p","-c:a","aac","-b:a","32k","-af","volume=0.05","weekly-operations-sync.mp4"], check=True)
print(sorted(os.listdir(OUT)))
