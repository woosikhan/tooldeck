/* AdSense configuration.
 *
 * After AdSense approves the site, paste your publisher ID and ad-unit slot IDs here.
 * Nothing else needs to change: site.js injects the AdSense script and fills every
 * .ad-slot__box on the page with a responsive ad unit using these values.
 *
 *   client : "ca-pub-1234567890123456"
 *   slots  : { top: "1234567890", inline: "2345678901", bottom: "3456789012" }
 *
 * Leave them empty ("") while the site is waiting for approval — ad slots stay
 * invisible and the pages stay fast. To preview the reserved space, add ?ads=preview
 * to any URL.
 */
window.ADSENSE = {
  client: "",
  slots: { top: "", inline: "", bottom: "" }
};
