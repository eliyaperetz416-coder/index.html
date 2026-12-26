# The old demo address, after the real app went live

Every page of the old demo (preview channel `design-demo` of the real project) shows one
screen that cannot be closed, with a link to the real app. `sw.js` replaces the demo's
offline copy on phones that installed it, clears its saved files and reloads them onto
this screen.

Deploy (from this folder, on eliya's computer):
`firebase hosting:channel:deploy design-demo --project shopping-list-app-2fa25`
