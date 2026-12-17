
t('E1-14', 'E1', 'Branding', 'Revert to default and switch back', OWN, 'Admin, Member',
  'E1-08 and E1-10 done (custom colour and logo saved).',
  '1. Org Settings → Organization → Branding → Default tab → click Revert to default.\n2. Look at the app as Admin and, after a reload, as Member.\n3. Go back to the Default tab → click Switch back to my custom branding.',
  'Step 2: the KMS blue, the KMS logo and normal text colours are back everywhere, and "Now using: KMS default" shows. Step 3: your saved logo and colours come back without re-entering them.')
t('E1-15', 'E1', 'Branding', 'AI suggests colour schemes from the logo, including text colour', OWN, 'Admin',
  'Your org has an OpenAI API key (Org Settings → API Key).',
  '1. Org Settings → Organization → Branding → AI suggestions tab.\n2. Click Upload a logo and choose test-logo.png.\n3. Wait for the schemes, then read each card.\n4. Click Apply on one scheme.\n5. (Optional) In an org with no API key, open the same tab.',
  'Step 3: four schemes appear, each with a name, a small preview and Primary, Accent and Text colours; any colour changed for readability is listed. Step 4: the logo and all three colours apply across the app (headings use the text colour in light mode). Step 5: a message says an API key is needed, with a link to add it. Set the branding back to default at the end.', 'test-logo.png')
