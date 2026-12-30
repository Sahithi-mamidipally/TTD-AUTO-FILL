// Delete details when the last TTD tab closes.
chrome.tabs.onRemoved.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: "https://ttdevasthanams.ap.gov.in/*" });
  if (tabs.length === 0) await chrome.storage.session.remove("pilgrims");
});
