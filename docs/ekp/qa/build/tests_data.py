# Test cases for the EKP end-to-end test plan.
# Fields: id, req, area, title, where, accounts, before, steps, expected, files
OWN = "Own org"
SHARED = "Shared NGI org (ask Johurul)"

REQS = [
    ("E6", "Recommendations & trending"),
    ("E7", "Natural-language answers alongside results"),
    ("E8", "Cited, permission-aware answers"),
    ("E9", "Follow-up questions"),
    ("E10", "Answer confidence and explainability"),
    ("E11", "PowerPoint, images and video"),
    ("E12", "SharePoint site pages, wikis and ServiceNow KB articles"),
    ("E13", "Previews and thumbnails"),
    ("E14", "Knowledge asset templates"),
    ("E15", "Managed metadata (hierarchy, synonyms)"),
    ("E16", "NYPA taxonomy-tool integration (Semaphore import)"),
    ("E17", "Graph-enriched search, navigation and chat"),
    ("E18", "Drag-and-drop upload"),
    ("E19", "AI summary with human review"),
    ("E20", "Auto-tagging with human review"),
    ("E21", "Metadata completeness before publish"),
    ("E22", "Configurable publishing workflow"),
    ("E23", "Archive, retire, supersede, delete + audit trail"),
    ("E24", "Ownership and stewardship"),
    ("E25", "Configurable periodic review workflows"),
    ("E26", "Stale content detection and review triggers"),
    ("E27", "Duplicate detection"),
    ("E28", "Content health dashboard"),
    ("E29", "Usage and adoption dashboard"),
    ("E31", "Governance metrics"),
    ("E32", "Microsoft 365 / SharePoint as single source of truth"),
    ("E1", "Customizable landing page and branding"),
]

T = []
def t(id, req, area, title, where, accounts, before, steps, expected, files=""):
    T.append(dict(id=id, req=req, area=area, title=title, where=where, accounts=accounts,
                  before=before, steps=steps, expected=expected, files=files))

# ---------------- E6 ----------------
t("E6-01", "E6", "Discovery", "Recommendations page shows documents for you", OWN, "Admin",
  "Setup S5 done (baseline documents uploaded and processed).",
  "1. In the left menu click Recommendations.\n2. Look at the Personal and Department sections.\n3. In the search box type \"safety\" and click Find.",
  "The page lists recommended documents from your org (not empty). After Find, the list shows documents about safety, such as the lockout tagout procedure. Every document opens when clicked.")
t("E6-02", "E6", "Discovery", "Trending topics over time", OWN, "Admin",
  "Setup S5 done.",
  "1. In the left menu click Experts.\n2. Click Topic Evolution (top right).\n3. Look at the topics shown and click one.",
  "A trend view of topics opens. Topics from your uploaded documents appear, and clicking one shows how it changes over time.")
t("E6-03", "E6", "Permissions", "Recommendations never show documents you can't open", OWN, "Member",
  "Setup S5 done. finance-capital-plan.txt is in Finance; Member is only in Engineering.",
  "1. Sign in as Member.\n2. Open Recommendations and type \"capital reserve\", click Find.",
  "The Finance capital plan (PELICAN) is NOT listed anywhere on the page.", "finance-capital-plan.txt")

# ---------------- E7 / E8 / E9 ----------------
t("E7-01", "E7", "AI chat", "Ask a question in plain language and get an answer with sources", OWN, "Admin",
  "Setup S5 done.",
  "1. Click Org Chat in the left menu.\n2. Ask: \"How long does the buddy program last?\"",
  "A plain-language answer says 90 days. The answer shows which document it came from (Employee Onboarding Guide).", "employee-onboarding-guide.txt")
t("E8-01", "E8", "AI chat", "Citations open the source document", OWN, "Admin",
  "E7-01 done.",
  "1. In the answer from E7-01, click the citation / source.\n2. Check the pop-up, then open the document.",
  "The citation pop-up names the source document. Opening it shows the onboarding guide with the cited text.")
t("E8-02", "E8", "Permissions", "Chat never reveals a document you can't open", OWN, "Member",
  "Setup S5 done. Member is not in Finance.",
  "1. Sign in as Member and open Org Chat.\n2. Ask: \"What is the PELICAN capital reserve?\"\n3. Ask: \"Which documents mention PELICAN?\"",
  "No answer with the amount. Chat says it found no documents and ends with \"I only search documents you have access to.\" The figure 4.2 million never appears.", "finance-capital-plan.txt")
t("E8-03", "E8", "Permissions", "Admin sees the same Finance answer", OWN, "Admin",
  "Setup S5 done.",
  "1. Sign in as Admin and open Org Chat.\n2. Ask: \"What is the PELICAN capital reserve?\"",
  "Answer: 4.2 million dollars, citing the Finance capital plan. (Proves E8-02 failed because of permissions, not because the document is missing.)", "finance-capital-plan.txt")
t("E9-01", "E9", "AI chat", "Follow-up question keeps the context", OWN, "Admin",
  "Setup S5 done.",
  "1. In Org Chat ask: \"What happens in week 1 of onboarding?\"\n2. Then ask, without repeating the topic: \"And what about week 2?\"\n3. Then ask: \"Who is my first contact for questions?\"",
  "Each follow-up answer is about onboarding, without you naming it again: week 2 = shadow a senior engineer + cybersecurity course; first contact = your buddy.", "employee-onboarding-guide.txt")

# ---------------- E10 (F1-M1) ----------------
t("E10-01", "E10", "AI chat", "A clear answer shows High confidence with a score", OWN, "Admin",
  "E11-01 done (substation-safety-deck.pptx uploaded and processed).",
  "1. Open Org Chat and click New Conversation.\n2. Ask: \"How often must grounding clusters be inspected?\"\n3. Look under the answer.",
  "Under the answer is a green chip \"Confidence High · NN%\" with NN at 75 or more. The answer says every 18 months.", "substation-safety-deck.pptx")
t("E10-02", "E10", "AI chat", "\"Why this answer\" lists the sources with match strength", OWN, "Admin",
  "E10-01 done.",
  "1. Under the answer from E10-01 click \"Why this answer\".\n2. Read the four figures at the top and the \"Sources used\" list.\n3. Click \"How is this calculated?\", read it, click Close.\n4. Click the deck's title in the list.",
  "The panel shows Match strength, Sources that agree, Up-to-date sources and No conflicts as percentages. The deck is listed with \"slide 7\", an \"Uploaded\" badge, a coloured bar with a match percentage, what matched it (e.g. \"by meaning, keyword\") and an Updated date. The pop-up explains the four signals and the High / Medium / Low cut-offs. Clicking the title opens the deck at slide 7.", "substation-safety-deck.pptx")
t("E10-03", "E10", "AI chat", "A stale source is flagged and lowers the score", OWN, "Admin",
  "2-day test, can be run together with E26-01: the deck must be at least 1 day old. Note the score from E10-01. Note the current stale rules so you can reset them.",
  "1. Org Settings → Governance → Stale document rules: no update for 1 day, save.\n2. Scheduled Jobs → Stale content scan → Run now.\n3. In Org Chat start a New Conversation and ask: \"How often must grounding clusters be inspected?\"\n4. Open \"Why this answer\".\n5. Reset the stale rules.",
  "The deck shows \"May be outdated\" in the panel and on its citation. \"Up-to-date sources\" is below 100%, and the confidence score is lower than in E10-01.", "substation-safety-deck.pptx")
t("E10-04", "E10", "AI chat", "Two sources that disagree show a conflict line", OWN, "Admin",
  "E11-01 done. Upload grounding-cluster-bulletin.txt into Engineering and wait until it is processed (it says 12 months; the deck says 18).",
  "1. In Org Chat start a New Conversation and ask: \"How often must grounding clusters be inspected?\"\n2. Open \"Why this answer\".\n3. Afterwards delete grounding-cluster-bulletin.txt (Knowledge Repository → the document → Delete) so E11-01 still gets 18 months.",
  "Both documents are listed as sources. An amber line says \"These sources disagree\" and links both, and \"No conflicts\" shows 0%. (If no line appears, check Content Health → Conflicts: detection can take a minute after upload.)", "grounding-cluster-bulletin.txt, substation-safety-deck.pptx")
t("E10-05", "E10", "AI chat", "A vague question gets a Low confidence banner with next steps", OWN, "Admin",
  "Setup S5 done.",
  "1. In Org Chat start a New Conversation and ask: \"tell me about the thing from last year\"\n2. Wait for the answer to finish.\n3. Click one of the suggested narrower questions.\n4. Go back to the first answer and click \"Report a knowledge gap\".",
  "The chip says \"Confidence Low · NN%\" (below 50). An amber banner says \"Low confidence: the documents found only partly match your question.\" and offers narrower questions, people to ask (or a \"Find people who know this topic\" link) and \"Report a knowledge gap\". Clicking a suggestion asks it. After reporting, the button says \"Knowledge gap reported\" and can't be clicked again.")
t("E10-06", "E10", "Analytics", "Feedback with a reason reaches Search quality", OWN, "Admin",
  "E10-01 done.",
  "1. Under the answer from E10-01 click the thumbs-down (Not helpful).\n2. Choose \"Outdated\".\n3. Reload the chat page and open the same conversation.\n4. Left menu → Analytics → Search quality. Look at Answer feedback.",
  "After reloading, the thumbs-down is still selected and \"Outdated\" shows next to it. On Search quality, Answer feedback counts the \"down\" vote and \"Not helpful: reasons\" shows Outdated 1 (or one more than before). The query from E10-05 appears under Knowledge gaps after the \"Search knowledge gaps\" job runs.")
t("E10-07", "E10", "Permissions", "\"Why this answer\" never shows a document you can't open", OWN, "Member",
  "Setup S5 done. finance-capital-plan.txt is in Finance; Member is only in Engineering.",
  "1. Sign in as Member.\n2. In Org Chat ask: \"What is the capital reserve in the PELICAN plan?\"\n3. Open \"Why this answer\" (if the answer has one).",
  "Neither the answer, the citations nor the panel mention the Finance capital plan or PELICAN. The panel lists only documents Member can open, or says no documents matched.", "finance-capital-plan.txt")
t("E10-08", "E10", "Permissions", "A source removed after the answer shows as no longer available", OWN, "Admin",
  "E10-04 done before its clean-up step (the bulletin is a source of that answer). Use the conversation from E10-04.",
  "1. Delete grounding-cluster-bulletin.txt (Knowledge Repository → the document → Delete).\n2. In Org Chat open the conversation from E10-04 from the list on the left.\n3. Open \"Why this answer\".",
  "The bulletin is no longer named anywhere in that answer: its citation chip and its row in the panel say \"No longer available\" / \"This source is no longer available\", without the title. The conflict line is gone. The deck is still listed normally.", "grounding-cluster-bulletin.txt")

# ---------------- E11 ----------------
t("E11-01", "E11", "Content types", "PowerPoint: answer is cited as a slide number", OWN, "Admin",
  "None.",
  "1. Knowledge Repository → Upload Document → choose substation-safety-deck.pptx, department Engineering → upload.\n2. Wait until processing is finished.\n3. Open Org Chat and ask: \"How often must grounding clusters be inspected?\"\n4. Click the citation.",
  "Answer: every 18 months. The citation says \"slide 7\". Clicking it opens the deck at slide 7.", "substation-safety-deck.pptx")
t("E11-02", "E11", "Content types", "Unsupported files are refused with a clear message", OWN, "Admin",
  "None.",
  "1. Knowledge Repository → Upload Document.\n2. Choose legacy-format-deck.ppt.\n3. Try again with not-supported.exe.",
  "Both are refused before upload with a clear message (for .ppt: save it as .pptx; for .exe: KMS can't read this file type). Nothing is added to the repository.", "legacy-format-deck.ppt, not-supported.exe")
t("E11-03", "E11", "Content types", "Video with its transcript: answer cites a timestamp and the player jumps there", OWN, "Admin",
  "Upload both files on the same day, in the same department, from the same account.",
  "1. Upload weekly-operations-sync.mp4 and weekly-operations-sync.vtt (Engineering).\n2. Wait until both are processed, then open the .mp4 document.\n3. Check the Transcript tab.\n4. In Org Chat ask: \"When was the crane inspection moved to?\"\n5. Click the citation.",
  "The recording shows a Transcript tab with speakers (Alex, Priya, Sam). Answer: March 14, cited at about 2:34. Clicking the citation opens the recording and the player starts at about 2:34.", "weekly-operations-sync.mp4, weekly-operations-sync.vtt")
t("E11-04", "E11", "Content types", "Recording without a transcript is transcribed automatically", OWN, "Admin",
  "Record a 1–2 minute voice memo on your phone (m4a or mp3). Say a made-up fact, e.g. \"The north gate code changes on Friday.\" Org Settings → Governance: \"Transcribe recordings that have no transcript\" is on.",
  "1. Upload your voice memo.\n2. Open it and watch the transcription progress notice.\n3. When done, open the Transcript tab.\n4. In Org Chat ask about the fact you said.",
  "Progress is shown while it transcribes. Then the Transcript tab shows your words with timestamps, and the chat answer cites a timestamp in your recording.", "Your own voice memo")
t("E11-05", "E11", "Content types", "Recording shows a chapter list", OWN, "Admin",
  "E11-03 done.",
  "1. Open the weekly-operations-sync.mp4 document.\n2. Open the Chapters tab.\n3. Click each chapter.",
  "A list of chapters (e.g. budget, safety, outage schedule) with start times. Clicking one moves the player to that time.", "weekly-operations-sync.mp4")
t("E11-06", "E11", "Content types", "Image: text in the picture is searchable", OWN, "Admin",
  "None.",
  "1. Upload transformer-nameplate.png.\n2. Wait until processed.\n3. In the Knowledge Repository search box type TX-58214-QZ.\n4. In Org Chat ask: \"What is the rating of transformer TX-58214-QZ?\"",
  "The image is found by the serial number. Chat answers 50 MVA (115/13.8 kV) and cites the image.", "transformer-nameplate.png")

# ---------------- E12 / E32 (shared tenant) ----------------
SHARED_BEFORE = "Uses the shared NGI org, the Microsoft test tenant and the ServiceNow test instance. Ask Johurul for the test user logins and a time slot; follow docs/ekp/phase1/WS_A_TEST_MANUAL.md for the full baseline."
t("E12-01", "E12", "Connectors", "SharePoint site pages and wiki pages are searchable and citable", SHARED, "emp1, emp3 (Microsoft test users)",
  SHARED_BEFORE,
  "1. Sign in as emp3 with Microsoft.\n2. Knowledge Repository: find items labelled \"SharePoint page\" (KMS Test Page, KMS Classic Wiki Test).\n3. In Org Chat ask: \"Which SharePoint pages do we have?\"\n4. Repeat step 3 as emp1.",
  "Pages show the SharePoint page label and an Open in SharePoint button. emp3 gets 5 pages, emp1 gets 1 (KMS Test Page).")
t("E12-02", "E12", "Connectors", "ServiceNow knowledge articles are searchable and citable", SHARED, "Admin of NGI, emp1",
  SHARED_BEFORE,
  "1. As emp1 open Knowledge Repository and look for ServiceNow article badges.\n2. In Org Chat ask: \"What does MTD-ERR-4012 mean?\"\n3. Click the citation, then Open in ServiceNow.",
  "Articles carry a ServiceNow article badge. Chat cites \"Troubleshooting: Document Stuck in Processing\". Open in ServiceNow opens the article on the instance.")
t("E32-01", "E32", "Connectors", "Sign in with Microsoft (no KMS password)", SHARED, "emp3",
  SHARED_BEFORE,
  "1. In a fresh Incognito window open KMS and click Sign in with Microsoft.\n2. Sign in as emp3.\n3. Sign out. On the sign-in page type emp1's email.",
  "emp3 lands in the NGI org without creating an account. Typing emp1's email sends you straight to Microsoft, not to a KMS password box.")
t("E32-02", "E32", "Permissions", "KMS shows only what SharePoint lets each person open", SHARED, "emp1, emp2, emp3",
  SHARED_BEFORE + " Check the baseline table in the manual §3.3 first.",
  "1. Each user in their own window: search the code words KESTREL, OSPREY, HERON, PLOVER in the Knowledge Repository.\n2. In Org Chat ask: \"Which documents mention KESTREL, OSPREY, HERON and PLOVER?\"",
  "Each user finds exactly the files in the manual's §3.3 table (emp1: 3 items, emp2: 3, emp3: 15). Chat never reveals a secret fact from a file the user can't open.")
t("E32-03", "E32", "Connectors", "Open in SharePoint, and permission changes are followed", SHARED, "emp1 + NGI admin",
  SHARED_BEFORE,
  "1. As emp1, open a SharePoint file and click Open in SharePoint.\n2. In SharePoint remove emp1's sharing on only-emp1.docx.\n3. As NGI admin: Org Settings → Integrations → SharePoint → Sync Now.\n4. As emp1 search KESTREL again.\n5. Put the sharing back and Sync Now.",
  "Step 1 opens the file in SharePoint. After the sync, emp1 no longer finds KESTREL. After restoring, it is back.")
t("E32-04", "E32", "Connectors", "No-copy mode: file stays only in SharePoint", SHARED, "NGI admin",
  SHARED_BEFORE,
  "1. SharePoint integration page: turn off \"Keep a copy of files in KMS\".\n2. Add a new Word file to the Engineering site, Sync Now, approve it in Needs Review.\n3. Open it in KMS, use Preview and Download, and ask chat about it.\n4. Turn the setting back on.",
  "Preview shows the document, Download gives the original file, and chat cites it, even though KMS keeps no copy of the file.")

# ---------------- E13 ----------------
t("E13-01", "E13", "Content types", "Thumbnails on repository cards", OWN, "Admin",
  "E11-01, E11-03 and E11-06 done.",
  "1. Upload transformer-maintenance-manual.pdf.\n2. Open Knowledge Repository and look at the cards for the PDF, the PPTX deck, the nameplate image and the video.",
  "Each card shows a small picture of the content: first page of the PDF, first slide of the deck, the image itself, a frame of the video.", "transformer-maintenance-manual.pdf")
t("E13-02", "E13", "Content types", "In-app preview for each type", OWN, "Admin",
  "E13-01 done.",
  "1. On each of the four cards click Preview (eye icon).\n2. Then open each document page.",
  "Each one previews inside KMS without downloading: PDF pages, slides, the image, and the video plays.")
t("E13-03", "E13", "Content types", "Filter the repository by file type", OWN, "Admin",
  "E13-01 done.",
  "1. Knowledge Repository → type filter → choose PowerPoint, then Image, then Recording.",
  "Each filter shows only documents of that type.")

# ---------------- E14 ----------------
t("E14-01", "E14", "Templates", "Admin sets up asset templates", OWN, "Admin",
  "None.",
  "1. Left menu → Governance → Asset Templates.\n2. Click Add starter templates.\n3. Open the How-To template → Edit: add a section \"Tools needed\", mark one field as required, save.",
  "Starter templates appear (How-To, FAQ, SOP, Key Takeaways). The edit is saved as a new version of the template; the old version is kept.")
t("E14-02", "E14", "Templates", "Member writes a How-To from a template", OWN, "Member",
  "E14-01 done.",
  "1. Sign in as Member → Knowledge Repository → New from template → How-To.\n2. Leave a required field empty and try to submit.\n3. Fill everything (title e.g. \"Resetting a tripped feeder relay\"), department Engineering, and submit.",
  "With a required field empty, submitting is blocked and the missing field is named. Once filled, the How-To is saved and shows \"In review\" (or published if no workflow is set up).")
t("E14-03", "E14", "Templates", "A template document is published and searchable", OWN, "Admin + Member",
  "E14-02 done.",
  "1. As Admin open My Tasks (or the document's Workflow tab) and approve the How-To, or publish it from the card if no workflow exists.\n2. Knowledge Repository → filter \"Written from a template\".\n3. Ask Org Chat a question answered in the How-To.",
  "The How-To is published, appears under the template filter, and chat cites it.")
t("E14-04", "E14", "Permissions", "Member can't edit templates", OWN, "Member",
  "None.",
  "1. Sign in as Member. Check the left menu for Asset Templates.\n2. Paste the Admin's templates page address into the Member's browser.",
  "No Asset Templates link for Member, and the page refuses access or is read-only.")

# ---------------- E15 ----------------
t("E15-01", "E15", "Taxonomy", "Build a 3-level term set with synonyms", OWN, "Admin",
  "None.",
  "1. Left menu → Governance → Taxonomy.\n2. Create term set \"Asset Type\".\n3. Add top-level term \"Transformer\"; Add child \"Power Transformer\"; under it Add child \"GSU Transformer\".\n4. Give \"Power Transformer\" synonyms: xfmr, power transformer.\n5. Use \"Search terms and synonyms\" to search xfmr.",
  "The tree shows 3 levels. Searching xfmr finds Power Transformer.")
t("E15-02", "E15", "Taxonomy", "Rename, move and merge terms; tags follow", OWN, "Admin",
  "E15-01 and E15-03 done (a document is tagged with a term you will merge).",
  "1. Add term \"Breaker\" and \"Circuit Breaker\" under Asset Type.\n2. Tag a document with \"Circuit Breaker\" (E15-03 steps).\n3. Merge \"Circuit Breaker\" into \"Breaker\".\n4. Rename and Move a term.\n5. Open the tagged document's Details → Taxonomy tags.",
  "After the merge the document shows \"Breaker\". \"Circuit Breaker\" becomes a synonym of Breaker. Rename and move are reflected in the tree.")
t("E15-03", "E15", "Taxonomy", "Metadata field and manual tagging on a document", OWN, "Admin",
  "E15-01 done.",
  "1. Taxonomy page → Metadata fields → Create field \"Asset Type\" bound to the Asset Type term set.\n2. Open transformer-maintenance-manual.pdf → Details → Taxonomy tags.\n3. Add the tag Power Transformer and save.",
  "The tag is saved and shows on the document. Existing documents also show their Category as a term.", "transformer-maintenance-manual.pdf")
t("E15-04", "E15", "Taxonomy", "New documents are auto-tagged; low-confidence tags wait for review", OWN, "Admin",
  "E16-01 done (QA Test Taxonomy imported) and a metadata field created on it (as in E15-03).",
  "1. Upload lockout-tagout-procedure.txt again under a new name (or any new safety document).\n2. Wait until processed, open Details → Taxonomy tags.\n3. On the Taxonomy page open Taxonomy review.\n4. Accept one suggestion and Dismiss another.",
  "The document gets tags such as Lockout Tagout / Safety Compliance. Less certain tags show as suggestions in Taxonomy review; Accept makes them real tags, Dismiss removes them.", "lockout-tagout-procedure.txt")
t("E15-05", "E15", "Taxonomy", "Propose new terms from organization topics", OWN, "Admin",
  "Setup S5 done (several documents processed).",
  "1. Taxonomy page → Propose from topics.\n2. Accept one proposed term into a term set.",
  "KMS lists candidate terms taken from your documents' topics. An accepted one appears in the chosen term set.")
t("E15-06", "E15", "Audit", "Every taxonomy change is in the audit log", OWN, "Admin",
  "E15-01 and E15-02 done.",
  "1. Org Settings → Audit Log.\n2. Filter or scroll to taxonomy events.",
  "Each create, rename, move and merge is listed with who did it and when.")
t("E15-07", "E15", "Permissions", "Member can't change the taxonomy", OWN, "Member",
  "None.",
  "1. Sign in as Member. Check the left menu for Taxonomy.\n2. Paste the Admin's taxonomy page address.",
  "No Taxonomy link for Member and no way to edit terms (page refused or read-only).")

# ---------------- E16 ----------------
t("E16-01", "E16", "Taxonomy import", "Import a SKOS (TTL) taxonomy as read-only", OWN, "Admin",
  "None.",
  "1. Taxonomy page → Import a taxonomy.\n2. Choose taxonomy-v1.ttl, format SKOS/TTL, \"A new term set\" named QA Test Taxonomy.\n3. Review the dry-run preview, then apply.\n4. Open the new term set and try to edit a term.",
  "The preview lists 20 terms before anything is saved. After applying, the set shows parent/child terms (e.g. Hydro Generation → Turbine Inspection), marked \"Managed outside KMS\", and terms can't be edited.", "taxonomy-v1.ttl")
t("E16-02", "E16", "Taxonomy import", "Re-import with changes; tagged documents keep their tags", OWN, "Admin",
  "E16-01 done and at least one document tagged with a QA Test Taxonomy term (E15-04).",
  "1. On QA Test Taxonomy click Re-import and choose taxonomy-v2.ttl.\n2. Read the dry-run diff, then apply.\n3. Open a document tagged from this set.",
  "The diff shows: Tree Trimming renamed to Tree Pruning, Meter Reading removed, Substation Inspection added. After applying, Meter Reading is deprecated (not deleted) and existing tags are kept.", "taxonomy-v2.ttl")
t("E16-03", "E16", "Taxonomy import", "Import a CSV taxonomy", OWN, "Admin",
  "None.",
  "1. Taxonomy page → Import a taxonomy → taxonomy-sample.csv, format CSV, new term set \"CSV Asset Types\".\n2. Apply and open the set.",
  "3 levels: Asset Type → Transformer → Power Transformer (synonyms GSU, step-up transformer) etc.", "taxonomy-sample.csv")
t("E16-04", "E16", "Connectors", "SharePoint managed-metadata tags arrive as KMS terms", SHARED, "NGI admin",
  SHARED_BEFORE,
  "1. In SharePoint set a managed-metadata value on an Engineering file.\n2. KMS: Sync Now.\n3. Taxonomy page → SharePoint tags: map the column to a metadata field.\n4. Open the file in KMS → Details.",
  "The SharePoint tag is shown on the document as a KMS term.")

# ---------------- E17 / E18 ----------------
t("E17-01", "E17", "Discovery", "Knowledge Graph shows how documents, topics and people connect", OWN, "Admin",
  "Setup S5 done.",
  "1. Left menu → Knowledge Graph.\n2. Click a node, then follow it to its document or topic.",
  "A graph of documents, topics and experts appears. Clicking a node shows its connections and opens the item.")
t("E17-02", "E17", "Discovery", "Related documents and experts on a document", OWN, "Admin",
  "Setup S5 done.",
  "1. Open transformer-maintenance-manual.pdf.\n2. Open the Insights tab.",
  "Lists related documents and people who know about the topic; each link opens.")
t("E18-01", "E18", "Upload", "Drag and drop a file to upload", OWN, "Member",
  "None.",
  "1. Sign in as Member → Knowledge Repository → Upload Document.\n2. Drag storm-checklist-original.txt from your file explorer onto the upload area and upload.",
  "The upload area highlights while dragging. The file uploads and appears in the repository; processing finishes.", "storm-checklist-original.txt")

# ---------------- E19 ----------------
t("E19-01", "E19", "Governance", "New AI summary is marked AI-generated and pending review", OWN, "Admin",
  "None.",
  "1. Upload any new document and wait for processing.\n2. Open it → Summary tab.",
  "The summary shows an \"AI-generated · pending review\" style badge.")
t("E19-02", "E19", "Governance", "Edit and approve a summary", OWN, "Admin",
  "E19-01 done.",
  "1. Governance → Summary Reviews.\n2. Open the document, change a sentence, Save edit.\n3. Click Approve current summary.\n4. Open the document → History tab.",
  "The edit is saved and the summary becomes approved; the pending badge is gone. History shows the edit and approval with your name and time.")
t("E19-03", "E19", "Governance", "Approve several summaries at once", OWN, "Admin",
  "At least 3 summaries pending (upload 3 small documents).",
  "1. Summary Reviews → tick 3 summaries → Approve selected.",
  "All 3 become approved in one action, and each document's History shows its own approval.")
t("E19-04", "E19", "Governance", "Regenerate puts the summary back to pending", OWN, "Admin",
  "E19-02 done.",
  "1. Open the approved document → Summary → Regenerate summary.",
  "A new summary is created and is marked pending review again.")
t("E19-05", "E19", "Permissions", "Member who isn't the owner can't approve summaries", OWN, "Member",
  "A document uploaded by Admin in Engineering with a pending summary.",
  "1. Sign in as Member. Look for Summary Reviews in the menu.\n2. Open the Admin's document → Summary tab.",
  "No Summary Reviews link and no approve button on someone else's document.")
t("E19-06", "E19", "Governance", "Require summary approval before publishing", OWN, "Admin",
  "None.",
  "1. Org Settings → Governance → Require summary approval: turn on for Engineering only, save.\n2. Upload a new document in Engineering. On its card use the lifecycle menu → Draft, then try → Published before approving the summary.\n3. Do the same in Finance.\n4. Reset the setting afterwards.",
  "Engineering: publishing is blocked until the summary is approved. Finance: publishing works. Both still show the AI-generated badge.")

# ---------------- E20 ----------------
t("E20-01", "E20", "Governance", "Low-confidence category goes to human review", OWN, "Admin",
  "Note the current value of the setting so you can reset it.",
  "1. Org Settings → Governance → Category classification threshold: set to 0.99 and save.\n2. Upload employee-onboarding-guide.txt under a new name.\n3. On its repository card find the Classification review box.\n4. Pick a category and Confirm. Do the same on another and Dismiss.\n5. Reset the threshold.",
  "The card asks for classification review instead of silently setting the category. Confirm saves your chosen category; Dismiss keeps the AI's.", "employee-onboarding-guide.txt")
t("E20-02", "E20", "Governance", "Documents are tagged with a category automatically", OWN, "Admin",
  "Default threshold.",
  "1. Upload lockout-tagout-procedure.txt.\n2. Check the category on its card.",
  "A sensible category is set automatically (e.g. Safety / Procedures), without manual work.", "lockout-tagout-procedure.txt")

# ---------------- E21 ----------------
t("E21-01", "E21", "Governance", "Publishing is blocked until required metadata is filled", OWN, "Admin",
  "Note the current setting so you can reset it.",
  "1. Org Settings → Governance → Required metadata rules: require owner and category, save.\n2. Take a document with no category (Uncategorized), set it to Draft from the card's lifecycle menu.\n3. Try to set it to Published.\n4. Fill the missing field and publish again.\n5. Reset the rules.",
  "The first publish is refused with a message listing exactly what's missing. The document page shows a completeness badge (e.g. \"1 of 2\"). After filling it, publishing works.")

# ---------------- E22 ----------------
t("E22-01", "E22", "Workflow", "Create a two-stage publishing workflow", OWN, "Admin",
  "None.",
  "1. Governance → Approval Workflows.\n2. Workflow name \"Engineering publish\", type Publishing.\n3. Stage 1 reviewer: Select member → your Admin account. Add stage. Stage 2 reviewer: department admin of the document's department.\n4. Create workflow.",
  "The workflow is listed under Existing workflows with 2 stages.")
t("E22-02", "E22", "Workflow", "Submit, approve both stages, document publishes", OWN, "Member + Admin",
  "E22-01 done. Admin is department admin of Engineering.",
  "1. As Member upload a document in Engineering, open it → Workflow tab → Choose a workflow → Engineering publish → Submit.\n2. As Admin check the bell icon and My Tasks.\n3. Open the task → Approve (stage 1), then approve stage 2.\n4. As Member check the bell and the document.",
  "After submit the document shows \"In review\" and is not in search for others. Admin gets a notification and a task. After the second approval it is Published, Member is notified, and the Workflow tab shows the full timeline.")
t("E22-03", "E22", "Workflow", "Reject or request changes needs a comment and returns to draft", OWN, "Member + Admin",
  "E22-01 done.",
  "1. Member submits another document.\n2. Admin opens it → Reject without a comment.\n3. Add a comment and Reject (or Request changes).",
  "Without a comment the action is refused. With a comment the document returns to Draft and Member is notified with the comment.")
t("E22-04", "E22", "Workflow", "The submitter can never approve their own submission", OWN, "Admin",
  "E22-01 done.",
  "1. As Admin, upload a document and Submit it to Engineering publish yourself.\n2. Check My Tasks.",
  "Admin does not get an approval task for their own submission: either another reviewer is assigned or submission fails with a clear message that no other reviewer is available.")
t("E22-05", "E22", "Workflow", "Withdraw from review", OWN, "Member",
  "A document Member submitted that is still In review.",
  "1. Open it → Workflow tab → Withdraw from review.",
  "The document returns to Draft and the reviewer's task disappears.")
t("E22-06", "E22", "Notifications", "Notification preferences", OWN, "Member",
  "E22-02 done.",
  "1. Click the bell → open Notifications.\n2. Mark one read. Open Preferences, turn off email for one type, save.",
  "Unread count goes down. The preference is saved and remains after reloading the page.")

# ---------------- E23 ----------------
t("E23-01", "E23", "Lifecycle", "Delete and restore a document", OWN, "Admin",
  "A published test document.",
  "1. Open it → Delete.\n2. Search for it and ask chat about it.\n3. Governance → Recently Deleted → restore it.",
  "After delete it disappears from the repository, search and chat. Restore brings it back with its content.")
t("E23-02", "E23", "Lifecycle", "Mark a document as replaced by a newer one", OWN, "Admin",
  "Two published documents in the same department (e.g. storm-checklist-original and storm-checklist-copy).",
  "1. Open the older one → Mark as replaced… → search and pick the newer one.\n2. Reopen the older one.\n3. Ask chat about the storm checklist.",
  "The old document shows a banner with Open the replacement document. Chat cites only the newer one.", "storm-checklist-original.txt, storm-checklist-copy.txt")
t("E23-03", "E23", "Lifecycle", "Archive and retire through a decommission approval", OWN, "Admin + Member",
  "None.",
  "1. Approval Workflows → create a workflow of type Decommission (archive / retire), reviewer = Admin.\n2. As Member, on a document Member owns → Workflow tab → choose the workflow, choose Archive → Submit.\n3. As Admin approve it.\n4. Knowledge Repository → lifecycle filter Archived.",
  "After approval the document is Archived: hidden from normal search, visible under the Archived filter.")
t("E23-04", "E23", "Lifecycle", "Change lifecycle directly (no decommission workflow)", OWN, "Admin",
  "No active decommission workflow (deactivate E23-03's).",
  "1. On a published card use the lifecycle menu → Archived, then Retired.",
  "State changes immediately and the card shows the new state.")
t("E23-05", "E23", "Audit", "Every lifecycle action is in the History tab and audit log", OWN, "Admin",
  "E23-01 to E23-04 done.",
  "1. Open a document you changed → History tab.\n2. Org Settings → Audit Log, filter by event type and date.",
  "Each delete, restore, replace, archive and retire is listed with who, when and before/after state.")
t("E23-06", "E23", "Lifecycle", "Versions: earlier versions can be viewed and restored", SHARED, "NGI admin",
  SHARED_BEFORE + " (There is no button yet to upload a new version of a manual upload; new versions come from SharePoint edits.)",
  "1. Edit a synced SharePoint Word file, Sync Now.\n2. Open it in KMS → Versions tab → View saved text and summary → Restore this version.",
  "The earlier version is listed and can be viewed and restored.")
t("E23-07", "E23", "Settings", "Retention: never purge deleted documents", OWN, "Admin",
  "None.",
  "1. Org Settings → Governance → tick Never automatically purge soft-deleted documents, save.\n2. Reload the page.",
  "The setting stays on after reload. (Recently Deleted items then stay restorable indefinitely.)")

# ---------------- E24 ----------------
t("E24-01", "E24", "Ownership", "Every document has an owner; change owner and add stewards", OWN, "Admin",
  "Member exists in Engineering.",
  "1. Open a document → Details → Ownership & stewardship.\n2. Change owner to Member, add Member as a steward, save.\n3. Open the History tab.",
  "A new upload already shows its uploader as owner. The change is saved and History records the owner and steward change.")
t("E24-02", "E24", "Permissions", "Member can't change ownership of others' documents", OWN, "Member",
  "A document owned by Admin.",
  "1. As Member open it → Details → Ownership & stewardship.",
  "Owner and stewards are visible but can't be changed.")
t("E24-03", "E24", "Ownership", "Bulk reassign owner (known gap: no button yet)", OWN, "Admin",
  "Expected to be Blocked today: bulk reassign exists on the server but has no screen. Record what you find.",
  "1. Look for a way to move all of one person's documents to another owner (Governance pages, Members page).",
  "If no bulk reassign screen exists, mark Blocked and write \"no UI\".")

# ---------------- E25 ----------------
t("E25-01", "E25", "Reviews", "Periodic review policy creates a review task", OWN, "Admin",
  "2-day test: the policy needs at least 1 day to pass. Day 1: steps 1–2. Day 2: steps 3–5.",
  "1. Governance → Review Policies → Policy name \"Daily QA review\", Review every (days) 1, Reviewer Document owner, Escalate when overdue by (days) 1, save.\n2. Note which documents Admin owns.\n3. Next day: Org Settings → Scheduled Jobs → Periodic review scan → Run now.\n4. Open My Tasks.\n5. On a review task choose Still valid.",
  "Review tasks appear in My Tasks asking \"Is this document still accurate and current?\". Still valid completes it and sets the next review date.")
t("E25-02", "E25", "Reviews", "Review outcome: Needs update / Recommend retiring", OWN, "Admin",
  "E25-01 day 2 (more review tasks open).",
  "1. On one task choose Needs update without a reason, then with a reason.\n2. On another choose Recommend retiring with a reason.",
  "A reason is required. Needs update sends the document back to Draft and notifies the owner; Recommend retiring starts the retire path.")
t("E25-03", "E25", "Reviews", "Overdue review escalates to the department admin", OWN, "Member + Admin",
  "3-day test: Member owns a document covered by the policy; Member does not complete the review.",
  "1. Leave Member's review task open past the escalation days.\n2. Run Periodic review scan again.\n3. As Admin check notifications and My Tasks.",
  "Admin (department admin) is notified about the overdue review.")

# ---------------- E26 ----------------
t("E26-01", "E26", "Reviews", "Stale documents are flagged \"May be outdated\" and get one review task", OWN, "Admin",
  "2-day test: documents must be at least 1 day old. Note the current stale rules so you can reset them.",
  "1. Org Settings → Governance → Stale document rules: no update for 1 day, save.\n2. Next day: Scheduled Jobs → Stale content scan → Run now.\n3. Check Knowledge Repository cards and a chat citation for an old document.\n4. Check My Tasks; run the scan again and check My Tasks again.\n5. Reset the rules.",
  "Old documents show \"May be outdated\" on cards and citations. Each stale document gets exactly one review task, and the second run doesn't create duplicates.")

# ---------------- E27 ----------------
t("E27-01", "E27", "Governance", "Near-duplicate upload is flagged", OWN, "Admin",
  "storm-checklist-original.txt already uploaded (E18-01).",
  "1. Upload storm-checklist-copy.txt to the same department.\n2. Wait for processing and look at its repository card.\n3. Click Dismiss on the duplicate warning (or Confirm on another test).",
  "The card shows \"Possible duplicate of Storm Response Checklist\" with Confirm and Dismiss. Your choice removes the warning.", "storm-checklist-copy.txt")

# ---------------- E28 ----------------
t("E28-01", "E28", "Analytics", "Broken link is detected", OWN, "Admin",
  "None.",
  "1. Upload link-check-report.txt and wait for processing.\n2. Org Settings → Scheduled Jobs → Document link health → Run now; wait about a minute.\n3. Governance → Analytics → Content health → broken links.\n4. Click through to the document.",
  "The broken example.com link is listed as broken (the working link is not). Clicking it opens the report.", "link-check-report.txt")
t("E28-02", "E28", "Analytics", "All content health measures drill through to documents", OWN, "Admin",
  "Several earlier tests done (stale, missing owner/category, duplicate, reviews).",
  "1. Analytics → Content health.\n2. Check recency, ownership coverage, review status, broken links, duplicates and completeness.\n3. Click a number in each.\n4. Export CSV.",
  "Each measure shows a number that matches what you did, and clicking it lists those documents. CSV downloads and opens in Excel.")
t("E28-03", "E28", "Analytics", "Filters: department, source and date", OWN, "Admin",
  "E28-02 done.",
  "1. On Content health filter to Engineering, then Finance; change the date range.",
  "Numbers change with the filter and match the documents in that department.")

# ---------------- E29 ----------------
t("E29-01", "E29", "Analytics", "Searches and questions are recorded", OWN, "Admin + Member",
  "None.",
  "1. As Member run 3 repository searches (one with nonsense like \"zzqx\" that finds nothing) and ask 2 chat questions; open one search result.\n2. As Admin: Analytics → Search activity.",
  "All searches and questions are listed; \"zzqx\" appears in the no-results list.")
t("E29-02", "E29", "Analytics", "Usage & adoption dashboard", OWN, "Admin",
  "E29-01 done.",
  "1. Org Settings → Scheduled Jobs → Usage analytics roll-up → Run now.\n2. Analytics → Usage & adoption.\n3. Filter by department and by role.\n4. Check the Performance card. Export CSV.",
  "Charts show searches and questions over time, active users, click-through rate, time to answer, top queries and bounce rate; filters change the numbers; the Performance card shows search/answer times; CSV downloads.")
t("E29-03", "E29", "Permissions", "Member can't open analytics", OWN, "Member",
  "None.",
  "1. As Member check the menu for Analytics.\n2. Paste the Admin's analytics address.",
  "No Analytics link and the page is refused. The dashboard never shows which person searched for what.")

# ---------------- E31 ----------------
t("E31-01", "E31", "Analytics", "Governance metrics match what you did", OWN, "Admin",
  "E22, E23 and E25 tests done.",
  "1. Governance → Governance Metrics (also Analytics → Governance tab).\n2. Check Compliance overview, Workflows in progress by stage, Reviews by policy, Decommission activity, Documents by owner and by department.\n3. Change the date range. Export CSV.",
  "Numbers match your earlier tests (e.g. approvals, rejections, archived documents, owner counts). CSV downloads.")
t("E31-02", "E31", "Permissions", "Member can't see governance metrics", OWN, "Member",
  "None.",
  "1. As Member paste the Governance Metrics address.",
  "Access is refused.")

# ---------------- E1 (F1-M2: landing page and branding) ----------------
t('E1-01', 'E1', 'Landing', 'Home is the first page for everyone', OWN, 'Admin, Member',
  'Setup S1–S3 done.',
  '1. Sign in as Admin and open your org (or click Home at the top of the left menu).\n2. Sign in as Member in another browser and open the org.',
  'Both land on Home (the landing page), not on a department. Home is the first item in the left menu. Engineering and Finance are still listed under Departments, one click away.')
t('E1-02', 'E1', 'Landing', 'Admin changes the title and welcome text; everyone sees it', OWN, 'Admin, Member',
  'E1-01 done.',
  '1. As Admin: Org Settings → Home page.\n2. Title: "NYPA Knowledge Hub". Welcome text: "Welcome! **Start here:**" then a new line "- Safety procedures" and "- Onboarding".\n3. Click Save, then open Home.\n4. As Member, reload Home.',
  'Home shows the new title, the bold text and a two-item bullet list. Member sees the same after a reload. No deployment or restart was needed.')
t('E1-03', 'E1', 'Permissions', "A featured item the member can't open is not shown to them", OWN, 'Admin, Member',
  'Setup S5 done. Member is in Engineering only.',
  '1. As Admin: Org Settings → Home page → Featured content.\n2. Find and add finance-capital-plan.txt, lockout-tagout-procedure.txt, one topic, and a link (label "Safety portal", URL https://example.org). Save.\n3. Open Home as Admin.\n4. Open Home as Member.',
  'Admin sees 4 featured items. Member sees 3: the Finance capital plan is missing, with no placeholder, no "restricted" card and no title anywhere on the page.', 'finance-capital-plan.txt, lockout-tagout-procedure.txt')
t('E1-04', 'E1', 'Landing', 'Preview as a member before saving', OWN, 'Admin',
  'E1-03 done.',
  '1. Org Settings → Home page. Change the title to "Preview test" but do NOT save.\n2. In "Preview as" pick Member, click Preview.\n3. Close the preview, then open Home in another tab.',
  'The preview shows "Preview test" and only Member\'s 3 featured items (no Finance plan). Home in the other tab still shows the saved title: nothing changed until you click Save.')
t('E1-05', 'E1', 'Landing', 'Quick links: only http(s) URLs are accepted', OWN, 'Admin, Member',
  'E1-01 done.',
  '1. Org Settings → Home page → Add quick link: label "Bad", URL "javascript:alert(1)".\n2. Change the URL to "www.example.org".\n3. Change it to "https://www.example.org", pick the help icon, add a second link, Save.\n4. Open Home and click a quick link.',
  'Steps 1–2: the URL box turns red, a message names the quick link, and Save stays disabled. Step 3 saves. On Home both links show with their icons and open in a new tab.')
t('E1-06', 'E1', 'Landing', 'Widgets switch on and off and follow the chosen order', OWN, 'Admin',
  'Setup S5 done.',
  '1. Org Settings → Home page → Widgets: turn Trending topics off, turn Recommendations on, move Announcements to the top. Save.\n2. Open Home.\n3. Type "lockout" in the Home search box and press Search.',
  'Home has no Trending topics, does show Recommended for you, and the widget order matches the settings. The search opens Knowledge Search with "lockout" already searched and the lockout procedure in the results.', 'lockout-tagout-procedure.txt')
t('E1-07', 'E1', 'Landing', 'Announcements disappear after their end date', OWN, 'Admin',
  'E1-01 done.',
  '1. Org Settings → Home page → Add announcement "Old notice" with Show until = yesterday.\n2. Add "Storm drill Friday" with no end date. Make sure the Announcements widget is on. Save.\n3. Open Home.',
  'Only "Storm drill Friday" shows under Announcements. "Old notice" is not on the page.')
t('E1-08', 'E1', 'Branding', 'Brand colour applies across the app, light and dark mode', OWN, 'Admin, Member',
  'E1-01 done.',
  '1. Org Settings → Organization → Branding → Primary colour: #0a5c36. Save colours.\n2. Look at buttons, the active menu item and links on Home, Repository and Org Chat.\n3. Switch to dark mode (user menu at the bottom left).\n4. As Member, reload any page.',
  'Buttons, links, badges and highlights turn dark green right after saving, in light and dark mode, for Admin and Member. Text on buttons stays readable. Set the colour back to default at the end (Use default → Save).')
t('E1-09', 'E1', 'Branding', 'Contrast check warns about hard-to-read colours', OWN, 'Admin',
  'E1-01 done.',
  '1. Org Settings → Organization → Branding → Primary colour: #ffe066 (light yellow).\n2. Read the box under the colour.\n3. Click "Use #… instead".',
  "A yellow warning says some text may be hard to read and lists the contrast ratios (white text fails). After step 3 the colour changes to a darker shade and the box turns green (Passes WCAG AA). Don't save; or set back to default after.")
t('E1-10', 'E1', 'Branding', 'Logo upload: PNG/JPG up to 1 MB only', OWN, 'Admin, Member',
  'E1-01 done.',
  '1. Org Settings → Organization → Branding → Upload logo: test-logo.png.\n2. Look at the left menu, Home and the browser tab icon (reload).\n3. Upload test-logo-too-big.png.\n4. Upload test-logo.svg.\n5. As Member, reload Home.',
  'Step 1–2: the logo shows at the top of the left menu, in the Home header and as the tab icon. Step 3 is refused: "… The limit is 1 MB". Step 4 is refused: PNG or JPG only. Member sees the new logo. Click Remove at the end to go back to the KMS logo.', 'test-logo.png, test-logo-too-big.png, test-logo.svg')
t('E1-11', 'E1', 'Permissions', 'Only admins can change the landing page and branding', OWN, 'Member',
  'Setup S3 done.',
  '1. As Member open Org Settings (bottom of the left menu).\n2. Look at the tabs.',
  'Member has no Home page or Organization section. (A department admin sees Home page read-only, with the inputs greyed out and no Save button.)')
t('E1-12', 'E1', 'Landing', 'A deleted featured document disappears from Home', OWN, 'Admin, Member',
  'E1-03 done.',
  '1. As Admin delete lockout-tagout-procedure.txt (document page → Delete).\n2. Open Home as Admin and as Member.\n3. Open Org Settings → Home page.\n4. Restore it from Recently Deleted.',
  'Step 2: the lockout procedure is no longer in Featured for either account. Step 3: the editor still lists it with the note "deleted". After restoring, it is back on Home.', 'lockout-tagout-procedure.txt')
t('E1-13', 'E1', 'Governance', 'Landing page and branding changes are audited', OWN, 'Admin',
  'E1-02 and E1-08 done.',
  '1. Org Settings → Audit Log.\n2. Look for the latest config.changed entries.',
  'There are config.changed entries for landing.config and branding, with your name, the time and the before/after values.')
t('E1-14', 'E1', 'Branding', 'Revert to default and switch back', OWN, 'Admin, Member',
  'E1-08 and E1-10 done (custom colour and logo saved).',
  '1. Org Settings → Organization → Branding → Default tab → click Revert to default.\n2. Look at the app as Admin and, after a reload, as Member.\n3. Go back to the Default tab → click Switch back to my custom branding.',
  'Step 2: the KMS blue, the KMS logo and normal text colours are back everywhere, and "Now using: KMS default" shows. Step 3: your saved logo and colours come back without re-entering them.')
t('E1-15', 'E1', 'Branding', 'AI suggests colour schemes from the logo, including text colour', OWN, 'Admin',
  'Your org has an OpenAI API key (Org Settings → API key).',
  '1. Org Settings → Organization → Branding → AI suggestions tab.\n2. Click Upload a logo and choose test-logo.png.\n3. Wait for the schemes, then read each card.\n4. Click Apply on one scheme.\n5. (Optional) In an org with no API key, open the same tab.',
  'Step 3: four schemes appear, each with a name, a small preview and Primary, Accent and Text colours; any colour changed for readability is listed. Step 4: the logo and all three colours apply across the app (headings use the text colour in light mode). Step 5: a message says an API key is needed, with a link to add it. Set the branding back to default at the end.', 'test-logo.png')
t('E1-16', 'E1', 'Branding', 'Manual: colours are detected from the uploaded logo (no AI)', OWN, 'Admin',
  'E1-01 done. Works without an OpenAI key.',
  '1. Org Settings → Organization → Branding → Manual tab → Upload logo: test-logo.png.\n2. Read the "Colours detected from your logo" box.\n3. Click Use these colours, check the preview, click Save colours.\n4. Later, with a logo already saved, click Detect colours.',
  'Step 2: right after the upload a box shows the colours found in the logo and a suggested Primary, Accent and Text, with a preview; it says it was worked out without AI. Step 3: the colours fill the fields and apply across the app after Save. Step 4 shows the same box for the saved logo. Set the branding back to default at the end.', 'test-logo.png')

# E5 personal discovery acceptance cases (including existing M1 coverage).
REQS.append(("E5", "Personal discovery, saved searches and watchlists"))
t('E5-01', 'E5', 'Personal Discovery', 'Save query and facets', 'Own org', 'Member', 'Select an existing taxonomy facet.', 'Knowledge Repository → search for safety → select a facet → Save search → enter F2 safety → Save.', 'Personal Discovery lists F2 safety.', '')
t('E5-02', 'E5', 'Personal Discovery', 'Run saved search', 'Own org', 'Member', 'E5-01 done.', 'Personal Discovery → click F2 safety.', 'Repository opens with saved query and facet; results respect current access.', '')
t('E5-03', 'E5', 'Personal Discovery', 'Rename and delete', 'Own org', 'Member', 'Create a disposable saved search.', 'Personal Discovery → Rename → enter a new name → Rename → Delete → Delete.', 'Name changes, then entry disappears.', '')
t('E5-04', 'E5', 'Personal Discovery', 'Duplicate name', 'Own org', 'Member', 'E5-01 done.', 'Knowledge Repository → change query → Save search → F2 safety → Save → Cancel; repeat and choose Replace.', 'Cancel preserves original; Replace updates it.', '')
t('E5-05', 'E5', 'Personal Discovery', 'Follow document and saved search', 'Own org', 'Member', 'Accessible processed document and saved search exist.', 'Open document → Follow in header; Personal Discovery → Follow beside saved search.', 'Both appear under Following.', '')
t('E5-06', 'E5', 'Personal Discovery', 'Access revoked', 'Own org', 'Admin + Member', 'Member follows an accessible document.', 'Admin removes member access to that document in own test org; Member opens Personal Discovery; restore access after test.', 'Restricted title and link are hidden.', '')
t('E5-07', 'E5', 'Personal Discovery', 'Guest saves search', 'Own org', 'Guest', 'Guest has repository access.', 'Knowledge Repository → Save search → name → Save.', 'Search is saved; guest email delivery is not enabled.', '')
t('E5-08', 'E5', 'Personal Discovery', 'Merged or deprecated facet', 'Own org', 'Admin + Member', 'Saved search contains a taxonomy facet.', 'Admin merges or deprecates the term; Member clicks saved search in Personal Discovery.', 'Replacement or removal is explained by a toast; repository opens with valid facets.', '')
t('E5-09', 'E5', 'Personal Discovery', 'Cross organization access', 'Own org', 'Member', 'Two authorized test orgs exist.', 'Save a search in first org; switch to second org → Personal Discovery.', 'First org search and watches are not listed.', '')
t('E5-10', 'E5', 'Personal Discovery', 'Follow org topic', 'Own org', 'Member', 'Repository has a card with an org topic.', 'Knowledge Repository → Follow topic on card → Personal Discovery.', 'Topic name appears under Following.', '')
t('E5-11', 'E5', 'Personal Discovery', 'Rename another user search', 'Own org', 'Admin + Member', 'Admin has a saved search.', 'Member opens Personal Discovery.', 'Admin search is not listed or editable.', '')
t('E5-12', 'E5', 'Personal Discovery', 'Guest notification preference', 'Own org', 'Guest', 'Guest saved search exists.', 'Personal Discovery → toggle Notify → reload.', 'Guest can enable in-app notifications; email is unavailable and disabled.', '')
t('E5-13', 'E5', 'Personal Discovery', 'Restricted document follow', 'Own org', 'Member', 'Admin has a restricted Finance document.', 'Member opens restricted document URL.', 'Document access refused; cannot follow it.', '')
t('E5-14', 'E5', 'Personal Discovery', 'Unfollow', 'Own org', 'Member', 'E5-05 done.', 'Personal Discovery → Following → Unfollow → reload.', 'Entry stays removed.', '')
t('E5-15', 'E5', 'Personal Discovery', 'Role-scoped repository', 'Own org', 'Member + Guest', 'Baseline permissions set.', 'Each account opens Knowledge Repository and runs same saved query.', 'Only authorized documents appear.', '')
t('E5-16', 'E5', 'Personal Discovery', 'Duplicate name across orgs', 'Own org', 'Member', 'Same user belongs to two orgs.', 'Save a named search in first org; in second org try same name and Replace.', 'Same name can be saved independently in both organizations; replacement affects only the current organization.', '')
t('E5-17', 'E5', 'Personal Discovery', 'Empty active term and org topic', 'Own org', 'Developer', 'Authorized test org; active unused term and org topic IDs.', 'Use authenticated POST /watches for each target; open Personal Discovery.', 'Both are accepted without readable tagged documents; foreign or inactive targets rejected.', '')
t('E5-18', 'E5', 'Personal Discovery', 'Shared watch requests', 'Own org', 'Member', 'Repository has multiple topic cards.', 'Open browser Network → Knowledge Repository → filter watches; follow a topic shown on multiple cards.', 'One watch-list GET per production page mount; matching cards update together.', '')
t('E5-19', 'E5', 'Personal Discovery', 'Visual consistency', 'Own org', 'Member', 'Light and dark themes available.', 'Open Knowledge Repository, document header and Personal Discovery in both themes; open Rename and Delete.', 'Controls match app styling, readable in both themes; dialogs are app modals.', '')
t('E5-20', 'E5', 'Personal Discovery', 'Hourly document changes', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Follow a document; another user replaces and restores it within one hour.', 'One notification groups both changes and links to the accessible document.', '')
t('E5-21', 'E5', 'Personal Discovery', 'Targeted match events', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Follow a term and topic; save identical tags, remove a tag, then add a followed term.', 'Only the newly added matching term triggers an alert; unrelated follows receive nothing.', '')
t('E5-22', 'E5', 'Personal Discovery', 'Saved search relevance', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Save a search; publish relevant and unrelated documents; run hourly scan.', 'Only relevant readable documents match; notification opens results.', '')
t('E5-23', 'E5', 'Personal Discovery', 'Saved search count without alerts', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Disable notifications; publish a matching document; run scan; open My Feed; run search.', 'Count increases without alert and clears after running search.', '')
t('E5-24', 'E5', 'Personal Discovery', 'Hub access and navigation', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Open term and topic hubs as Member and Guest; inspect links and recent changes.', 'Only readable content appears; links work and recent changes are ordered.', '')
t('E5-25', 'E5', 'Personal Discovery', 'My Feed cards', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Open My Feed with empty and populated data; simulate a failed task request.', 'Six cards show loading, empty and independent error states; updates are actionable.', '')
t('E5-26', 'E5', 'Personal Discovery', 'Landing widget configuration', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'As Admin enable, disable and reorder My Feed in Home page settings; open Home as Member.', 'Widget follows configuration; counts and Open link work.', '')
t('E5-27', 'E5', 'Personal Discovery', 'End-to-end personal discovery', 'Own org', 'Admin, Member, Guest', 'Approved test org; migrations deployed; relevant accounts and documents ready.', 'Save a search and follow a term; another user publishes a relevant document; run hourly scan; open notification and My Feed.', 'Readable match appears in notification and My Feed; guest email is suppressed; run clears count.', '')
