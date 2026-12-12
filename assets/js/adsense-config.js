/* AdSense configuration.
 *
 * After AdSense approves the site, paste your publisher ID and ad-unit slot IDs here.
 * Nothing else needs to change: site.js injects the AdSense script and fills every
 * .ad-slot__box on the page with a responsive ad unit using these values.
 *
 *   client : "ca-pub-1234567890123456"
 *   slots  : { top: "1234567890", inline: "2345678901", bottom: "3456789012" }
 *
 * While the site is waiting for approval, ad slots stay invisible and the pages stay
 * fast. To preview the reserved space, add ?ads=preview to any URL.
 *
 * The publisher ID is also written as a static script tag and a
 * google-adsense-account meta tag in the <head> of every page; that is what AdSense
 * reads when it verifies site ownership. site.js skips injecting a duplicate script.
 */
window.ADSENSE = {
  client: "ca-pub-5456891389258750",
  slots: { top: "7986502773", inline: "1120169532", bottom: "2427054331" }
};
