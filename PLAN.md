# DSC 106 final project plan

Updated: December 1, 2026

## Core story

Explore how projected warming differs across regions and seasons, revealing what a global average hides. Move from a global map to latitude comparisons, then the contiguous US map, and finally let the reader zoom into a city and inspect its local model grid cell. Use linked visuals, concise annotations, and guided scrolling before inviting free exploration.

## Data and interpretation

- Model: ACCESS-CM2, realization r1i1p1f1, CMIP6 monthly near-surface air temperature (tas).
- Scenario: SSP2-4.5.
- Baseline: simulated historical climate during 1995–2014.
- Future comparison: projected climate during 2081–2100.
- Calculate each period mean using monthly temperatures weighted by days per month, then subtract baseline from future.
- Global and latitude-band averages include land and ocean and use cosine-of-latitude area weights.
- Six latitude bands each span 30 degrees. They do not have equal surface areas.
- Findings describe one model realization under one scenario, not observations, a model ensemble, or a certain forecast.

## Agreed idea: hottest places versus fastest warming

Highlight the equator and both polar regions to help readers distinguish absolute temperature from temperature change. Frame this as a question: “Are the hottest places also warming the fastest?”

- Add a clearly labeled equator and geographic reference labels for the North and South Poles on the global map, with a layout that remains readable on mobile.
- Connect those references to the existing low-latitude and high-latitude bands and linked chart.
- Explain that a place can have a colder baseline climate while experiencing a larger temperature increase.
- Use our calculated values to compare northern high latitudes with equatorial regions across annual and seasonal views.
- Keep hemispheres distinct: do not imply the two polar regions warm equally.
- Describe 60–90°N as northern high latitudes, rather than treating its regional average as a measurement at the North Pole.
- Our 0–30° bands are broad regions, not the equator itself or the exact tropics. Define any new equatorial/tropical region explicitly before calculating its summary.
- Current maps encode warming only. If we visually compare how hot places are, export and label actual baseline or future mean temperatures separately; never infer absolute heat from the warming colors.
- Implemented December 1: labeled equator and poles, a distinction between warming colors and absolute heat, and annual comparisons using our existing 30-degree bands. A direct comparison of absolute temperatures remains planned and requires another export.

## Professor feedback: global story to your city

Implemented for team review. After the guided global story, continue scrolling into a local exploration that answers “What does this warming look like near my city?”

- Introduce a city selector and a zoomable map after the global/seasonal narrative, before the final takeaway.
- Start with named city presets including San Diego; expand to city search only if its geographic coverage and lookup source are settled.
- After a city is selected, pan/zoom to its location, mark the city, and highlight the model grid cell used for the result.
- Show annual and seasonal warming for that cell relative to 1995–2014, alongside the global or latitude-band comparison.
- Keep the existing model, scenario, periods, and warming scale consistent across global and local views.
- Current data already contains global annual and seasonal warming for every grid cell; no new temperature download is required for this first local view.
- Geographic zoom does not add climate resolution. Clearly label results as “model grid near [city]” rather than precise city or neighborhood forecasts.
- The native grid is 1.25° latitude by 1.875° longitude. Show the actual cell footprint and coordinates; coastal cells may include both land and ocean.
- Provide buttons or a selector as alternatives to map gestures. Respect reduced-motion preferences for the scroll transition and zoom.
- Implemented December 1: 11 US city presets, a zoomable global map, click and coordinate selection worldwide, model cell outlines, annual/seasonal results, and comparisons with global and latitude averages. The local section zooms toward the default city when first reached by scrolling.


- Updated December 1: added the five highest annual warming city reference points worldwide among 5,861 GeoNames populated city entries with recorded population at least 100,000. They are Saguenay, Trois-Rivières, Arkhangelsk, Severodvinsk, and Québec City. San Diego remains the default; the original US references remain available. The selector groups the five and displays annual warming for every preset.
- Ranking provenance and exact coordinates are saved in `data/city-warming-ranking.json` (GeoNames, CC BY 4.0). Reproduce with `python scripts/rank_city_warming.py /path/to/cities15000.zip`. Rank annual cell warming, breaking ties by recorded population then GeoNames ID. The source archive hash identifies the downloaded snapshot; city populations are not from a uniform census year. Arkhangelsk and Severodvinsk share a cell, as do Québec City and the next tied candidate, Lévis; Québec City wins that cutoff tie by population. These are dataset reference points in one model/scenario, not a universal ranking of precise city forecasts.

## Implemented

- Notebook analysis and validated annual/seasonal map and latitude-band JSON exports.
- Warming-themed webpage with model, scenario, baseline, methods, and a concluding takeaway.
- Equal Earth global map with land and ocean coverage, seasonal switching, map tooltips, and latitude selection.
- Linked latitude comparison chart and five-step scrolling narrative.
- Manual exploration with Resume story, keyboard support, and compact-screen Previous/Next navigation.
- Contiguous US area map with seasonal switching and state boundaries.

## Remaining work

1. Review and refine the implemented global-to-city exploration with the team and professor.
2. Extend the equator/poles comparison with absolute temperatures if retained in scope; existing warming comparisons and map reference labels are implemented.
3. Implemented: global, tropical, and northern annual trends for 2015–2100, centered complete 11-year smoothing, year inspection, region filtering, and four 20-year comparison summaries.
4. Additional comparison periods are available in the regional trend chart; maps and city values still compare 2081–2100 with 1995–2014. Decide whether map-period switching is needed.
5. Refine annotations, responsive presentation, and the final takeaway after team/course-staff feedback.
6. Prepare the demo video and final deliverables against the course requirements.

## Version preservation

- Current development branch at the time of writing: prototype2.
- Previous prototype preserved on jshiu004/prototype at commit 864311a.
- Keep this file current as team decisions change. Check actual Git and deployment state rather than assuming these branch details stay current.

## Professor feedback: explain why each visualization was chosen

Implemented in the story text, beside the relevant views:

- Global Equal Earth map: connect warming to geographic locations while preserving relative areas.
- Linked bars: compare regional averages precisely on one axis against a global reference.
- Seasonal table: compare exact values side by side across months and regions.
- City zoom and cell outline: personalize the global pattern and expose the model’s spatial resolution.
- US map: familiar state boundaries and a shared color scale support geographic comparisons.
- Time series: show trajectories; distinguish annual variation from the smoothed trend.
- Scrolling: retain the same geographic context as the narrative changes regions and seasons.

Keep these explanations concise and tied to what a reader can learn. The demo narration should also explain these choices through the same concrete comparisons.

Story order: global and latitude exploration → seasonal comparisons → contiguous US map → city exploration → regional time trends → takeaway.

Removed the initial prototype reflection section from the webpage as the project moves toward the final presentation. Earlier versions remain in Git history.


## Final rubric review and polish — December 1

Reviewed https://dsc106.com/projects/final_project/ against the final deliverables rubric (20 points), rather than the earlier initial prototype requirements. This work targets the excellent criteria where defined; final grades remain the course staff's decision.

| Criterion | Implemented evidence / remaining action |
| --- | --- |
| Hook (1) | Opening question asks what the global average hides; numeric contrasts establish the question. |
| Storytelling (3) | Global warming, unequal regional/seasonal changes, then a familiar city's model cell. Ending now ties the selected place back to the main finding. |
| Visual encodings (3) | Equal Earth global geography, shared map color scale, aligned latitude bars, and a new seasonal paired-dot chart with a common zero-based axis. Filled and hollow markers distinguish the two comparison periods. Exact seasonal table remains available in an expandable section. |
| Interaction (3) | Two independent seasonal controls expose where the gap changes. New local context bars compare selected cell, global mean, and San Diego for the same months, with a consistent scale across preset choices and seasons (expands for a custom cell outside that range). Positive and negative custom values are supported. |
| Annotations (1) | Seasonal chart identifies the largest gap; city chart explains the difference from global warming and identifies the strongest seasonal change. Cooling keys appear only in global/local seasons that actually contain cooling; US key stays absent. |
| Takeaways (2) | Closing text quantifies the global/northern contrast, names the seasonal contrast, reflects the user's city selection, and explains how the linked views reveal it. |
| Viewing experience (1) | Responsive control guidance matches scroll versus Next/Previous layouts, chart metadata is more readable, long city selectors fit narrow widths, and transient tooltips disappear while scrolling. Reduced-motion preference includes page scrolling. |
| Public page, public repository, embedded/linked video (1) | Existing GitHub Pages and public repo are the intended delivery. This polish is local until committed and pushed. Video URL is still missing; user will supply it later. Add the real video link or embed when available. |
| Video length (1), explanation (2), takeaway (2) | Remaining: record and publish the final demo on public YouTube, at most two minutes. Show the published site, title/team names in the opening frame, motivation, interactions and design choices, an interesting finding, and a clear ending. Demo due December 2; final deliverables December 9. |

Do not add placeholder video links or claim all submission requirements are complete while the video is unavailable. Recheck the published page after deployment and the final video against the final site.

Validation for this polish: JavaScript syntax and Git whitespace checks passed; all 85 HTML IDs are unique and all 26 local asset/fragment references resolve. Browser checks passed at 1366×900 (sticky story updates on scroll), 1366×768 (Next/Previous guidance and narrative updates), and 390×844 (no page overflow; seasonal labels and city comparison labels remain readable). Verified default northern seasonal gap 6.01°C, alternate seasonal selections, identical-season handling, Saguenay annual and December–February comparisons, and the −0.12°C custom March–May cell with a correctly drawn negative bar. No browser console errors were observed.


## US color scale refinement — December 2

Global annual cell warming peaks at 11.0523°C; the maximum over every season is 20.2194°C in December–February. The shared global/city scale rounds up to 24°C to cover all seasons. Within the US map window (including intersecting boundary cells and nearby Canada, Mexico, and ocean), annual warming reaches 5.3228°C and the maximum over all seasons reaches 7.3639°C.

The US map now defaults to a tighter 0–8°C regional color scale, derived by rounding its all-season maximum up to the next 2°C. This range stays fixed while changing seasons. A “Match global maps” option restores 0–24°C for direct color comparisons. A visible range badge, legend, map description, and explanatory caption identify the active scale. Cached rasters include both season and range so switching scale redraws the map correctly. Global/city map colors retain their common all-season range.

A temperature change converts as Δ°F = Δ°C × 1.8, without adding 32; +6°C is +10.8°F. This does not mean an absolute temperature of 6°C is 10.8°F.


### Shared scale endpoint updated to 20+°C

At the user's request, the global and city maps now share a 0–20°C color scale, with the top legend tick explicitly labeled “20+”. Only one cell in the exported dataset exceeds 20°C: the December–February maximum of 20.2194°C at 68.125°N, 175.3125°W. The darkest color includes values at or above 20°C; the legend explains this saturation, and tooltip/cell values retain exact temperature changes. Annual and other seasonal data are unaffected. US regional detail remains 0–8°C; its matched-global option now uses 0–20+°C. This supersedes the previous shared 0–24°C range.


## Square root color trial — December 2

Trying a square root transform for the shared 0–20+°C global/city color mapping to expose differences among the common 2–6°C values while retaining the full range. The legend explicitly names the transform, uses a uniform color ramp, and places real Celsius ticks (0, 1, 4, 9, 20+) at their corresponding square root positions. Seasonal and geographic views use the same shared mapping. The US regional 0–8°C mode remains linear; Match global maps uses the same square root scale as the global and city views. Numeric data, tooltips, regional averages, and the linear axes of other charts are unchanged.

Revert the trial by setting `sharedColorExponent` from `0.5` to `1` near the top of `main.js`; palettes, legend tick positions, explanatory notes, and method text automatically return to linear behavior. Bump the script query version when changing it so browsers load the reverted version. Full pretrial copies of `main.js`, `index.html`, `style.css`, and `PLAN.md` are also saved outside the repo at `/Users/justinshiu001/.codex/visualizations/2026/11/18/01a1f0fe-a4ed-7e23-a330-19dfa288d14f/linear-scale-backup/`.

Trial checks: JavaScript syntax and whitespace checks passed. Browser validation confirmed matching square root legends for global, city, and US matched views; linear 0/2/4/6/8 ticks for the US regional view; the unchanged +20.22°C maximum cell readout; and nonoverlapping legend labels with no horizontal page overflow at 390px width.


## Consistent map transform and simpler US controls — December 2

Square root color mapping is now applied to every temperature map: global and city views retain 0–20+°C, while the US map uses square root colors over its fixed 0–8°C regional range. The US global-scale toggle was removed at the user's request. Its legend has actual Celsius ticks at square root positions (0, 1, 2, 4, 8), and the range badge/caption explicitly distinguish its regional range from the other maps. Bars, seasonal dot comparisons, and time-series temperature axes remain linear for accurate positional comparisons. Changing `sharedColorExponent` to `1` restores linear colors on every map.


## Final map scale decision — December 2

All three maps now share one 0–20+°C square root color scale, including the US map. Equal colors therefore represent equal warming across geographic views and seasons. The separate 0–8°C regional range and its calculation have been removed, and the scale toggle stays removed. This supersedes the earlier regional-scale experiments. All legends use the same actual-Celsius ticks and square root positions (0, 1, 4, 9, 20+); exact readouts and the other charts' linear axes are unchanged.


## Location-search integration: step 2 — December 2

Merged prototype2 checkpoint `97ffdc8` into `feature/location-search`, resolving overlapping HTML, JavaScript, and CSS while retaining both the search feature and the latest story improvements. The separate worktree/preview is on port 8001; the main prototype2 checkout/preview remains on port 8000. Search and its seasonal profile temporarily remain in the original global explorer. Step 3 will move the search into the local city explorer and connect its results to that map's zoom and readouts. PR #1 remains open until that adaptation and final review are complete.

Validation for the branch update: JavaScript syntax and whitespace checks passed; unique HTML IDs and local asset/fragment references were checked. Browser checks confirmed Tokyo search and seasonal changes, the San Diego example, Saguenay preset (+5.14°C), all three matching map legends, six seasonal-comparison rows, and the loaded regional trend chart. No console errors were observed.


## Location-search integration: step 3 — December 2

Moved the existing worldwide place search into the local city explorer. Picking a result now pans/zooms the local map, marks the geographic reference point, outlines its model cell, and updates the existing local results. The opening global map again selects latitude bands; local choices and local seasonal buttons do not change the global story's state. Original GeoNames place data and attribution are retained. Search is lazy-loaded, debounced, and supports keyboard selection, accent normalization, decimal coordinates, no-result messages, and coordinate fallback when place names fail to load.

### Information parity with the original search

| Original search information or action | Combined local explorer |
| --- | --- |
| Place name, country/region, and geographic marker | Full search selection and result heading, local marker, zoom, and cell outline |
| Selected months and exact local warming | Existing month selector, large warming value, and highlighted seasonal row |
| Global average and difference for selected months | Existing context, comparison bars, and numeric difference annotation |
| Annual and four seasonal local values | One interactive seasonal profile, replacing the duplicate local-only table |
| Global reference for every seasonal value | Preserved global dot on every bar and added visible exact Global values beside Cell values |
| Click a seasonal bar to update the map | Seasonal buttons now update the local map and its results; temperature axes remain linear |
| Grid center, native resolution, and comparison periods | Existing grid-center and footprint details, added 1.25° × 1.875° resolution, retained baseline/future/model footnote |
| Clear a searched location / try San Diego | Reset to San Diego control plus the original San Diego and other presets |
| Worldwide city names, keyboard navigation, coordinate input, errors | Existing search module retained, plus synchronized preset/map/coordinate selections |

Our high-warming city presets, San Diego comparison, latitude-band context, global/local scale consistency, grid footprint, seasonal peak annotation, and personalized takeaway remain intact. All three maps retain the shared 0–20+°C square root color mapping.

Checks: syntax, whitespace, unique HTML IDs and local asset/fragment links; worldwide Tokyo and Montréal queries including keyboard selection; reset and preset/query synchronization; custom map selection and restored global band selection; the +20.22°C maximum and −0.12°C cooling cell; invalid coordinates and empty results; exact local/global seasonal values; and 390px mobile layout without page overflow or numeric overlap. The PR remains open for review before merging into prototype2.
