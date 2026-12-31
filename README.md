# PrintCSS.live Frontend

Here i am developing the new frontend for https://printcss.live


## Catalogue samples

The two catalogues share a lazy preview bundle of 82 OpenUI5 photos. See public/OpenUI5-LICENSE.txt. The editor keeps relative catalogue/ paths in exports and PDF submissions. The sandboxed preview receives only the bundled photos. Keep src/catalogue/*.jpg identical to the private renderer catalogue/*.jpg and update the renderer image first. To use the exported HTML in a standalone editor, copy the catalogue directory next to it.

## Deployment limits

The staging Worker requires authentication on every route. Keep its credentials and legal HTML outside Git. Retain the six requests per minute per IP and 250 ms Worker CPU settings when preparing a separate public Worker. Use a separate rate-limit namespace, distinct service binding and distinct daily rendering budget for production.
