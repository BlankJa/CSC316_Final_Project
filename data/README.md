# Data files

The site reads these cleaned exports directly. To regenerate all six files, use the three verified source snapshots described below.

| File | Grain | Readers and uses |
| --- | --- | --- |
| [hook_summary.json](hook_summary.json) | One citywide snapshot | [prediction.js](../js/prediction.js) uses the 158-neighbourhood total and the count without a branch for the estimate and reveal. |
| [operating_budget_2025.csv](operating_budget_2025.csv) | Eight selected services | [treemap.js](../js/charts/treemap.js) sizes each tile by gross expenditure. [grossNet.js](../js/charts/grossNet.js) compares gross, budgeted revenue and net on a common dollar scale. |
| [operating_budget_2025_lines.csv](operating_budget_2025_lines.csv) | 3,862 workbook rows | [treemap.js](../js/charts/treemap.js) groups expenses for spending lenses and receipts. [grossNet.js](../js/charts/grossNet.js) uses the revenue rows for the selected service’s funding breakdown. |
| [library_rates.csv](library_rates.csv) | Three neighbourhood income groups | [libraryRates.js](../js/charts/libraryRates.js) compares branch totals with population-adjusted rates and shows the denominator for each group. |
| [neighbourhood_branch_counts.csv](neighbourhood_branch_counts.csv) | 158 named neighbourhoods | [local-story.js](../js/local-story.js) uses the branch count for the lookup and `income_group` to open that group in the rates chart. |
| [branch_hours.csv](branch_hours.csv) | One scheduled interval or closure record per branch and day | [branchHours.js](../js/charts/branchHours.js) counts branches scheduled to be open at a selected weekday and time. It uses the group populations in [library_rates.csv](library_rates.csv) for its rates. |

[lens.js](../js/charts/lens.js) recaps the boundary count, branches per resident and Friday evening schedules. The optional gross/net comparison remains available from the budget ledger. [route-geometry.js](../js/route-geometry.js) embeds the neighbourhood outlines and streetcar line described under [Route geometry](#route-geometry).

## Rebuild the data

The raw files are not stored in the repository or the submission package. From the repository root, download the three files from the official links in the budget and library sections below and save them in `data/raw/` under the filenames given there. Both cleaners verify SHA-256 digests before processing, so a file that no longer matches the pinned snapshot stops the rebuild instead of changing the results. On 30 November 2026 all three official downloads still matched.

```sh
python3 -m pip install openpyxl==3.1.5
python3 scripts/clean_operating_budget.py
python3 scripts/clean_library_rates.py
```

The first command after installation writes both budget CSVs and checks the eight gross totals against published controls. The second writes `hook_summary.json`, the income-group rates, neighbourhood counts and branch schedule from the same branch inventory and neighbourhood join. The citywide controls are 100 physical branches and 69 neighbourhoods without one. To fetch the original budget workbook directly, use `python3 scripts/clean_operating_budget.py --download`. To read the library and Census snapshots from another folder, use `python3 scripts/clean_library_rates.py --raw PATH`.

## hook_summary.json

| Field | Meaning | Value |
|---|---|---|
| `neighbourhoods` | Toronto neighbourhoods (count) | 158 |
| `without_branch` | Neighbourhoods with no physical branch inside their boundaries (count) | 69 |
| `branches` | Physical Toronto Public Library branches (count) | 100 |

[clean_library_rates.py](../scripts/clean_library_rates.py) derives these counts from the neighbourhood lookup: the number of rows in `neighbourhood_branch_counts.csv`, the rows with zero branches and the sum of `physical_branches`.

## operating_budget_2025.csv

One row per selected service, 8 rows. Year: 2025 approved operating budget.

| Column | Type | Units |
|---|---|---|
| `service` | text | service name |
| `gross_millions` | number | CAD millions |
| `revenue_millions` | number | CAD millions (budgeted revenues) |
| `net_millions` | number | CAD millions (gross minus budgeted revenues) |

Budget checks from the source workbook

| Service | Gross (CAD millions) | Budgeted revenue (CAD millions) | Net (CAD millions) |
| --- | ---: | ---: | ---: |
| Children's Services | 1,672.5 | 1,577.7 | 94.8 |
| Toronto Public Library | 268.9 | 21.8 | 247.1 |

The four largest selected services account for CAD 7.158 billion, or 73.3% of the eight-service gross total of CAD 9.766 billion. Every $100 in the treemap uses that total as its denominator. The library accounts for $2.75. Its optional expense breakdown in the ledger includes $1.51 in the `Salaries` category on the same scale.

The eight gross totals match the published gross expenditures at the report’s precision of CAD thousands. [City of Toronto 2025 Budget Summary, Appendix 1.1.2](https://www.toronto.ca/wp-content/uploads/2025/05/96a6-2025-City-of-Toronto-Budget-Summary.pdf)

## operating_budget_2025_lines.csv

The two CSVs come from the same 2025 approved workbook. The detail file retains 3,566 expense rows and 296 revenue rows for the eight selected programs. `source_row` points to the original Excel row in the `Open Data` worksheet. `service` is the workbook’s Program, and `service_line`, `activity`, `category`, `subcategory` and `item` retain its spending classifications. `type` distinguishes Expenses and Revenues. `signed_cad` is the workbook amount in CAD, including zero values and negative adjustments.

For each program, gross is the sum of expense rows. Budgeted revenue is the negated sum of signed revenue rows. Net is gross minus this revenue. The summary divides these CAD values by 1,000,000. The treemap receipt scales each expense subtotal to the eight-service gross total and rounds each displayed line separately. The gross/net detail groups signed revenue amounts by category and item and checks the unrounded subtotal against the service’s summary revenue in cents. The original workbook filename is `approved-operating-budget-summary-2025.xlsx`. [Official 2025 workbook](https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/2c90a5d3-5598-4c02-abf2-169456c8f1f1/resource/f9def3c1-a97f-4d31-bc58-c0494d750b80/download/approved-operating-budget-summary-2025.xlsx)

## library_rates.csv

One row per neighbourhood income group, 3 rows.

| Column | Type | Units |
|---|---|---|
| `income_group` | text | Lower, Middle, Higher |
| `income_above`, `income_up_to` | number or empty | Lower (exclusive) and upper (inclusive) bounds of 2020 median household income in CAD. An empty bound is open-ended. |
| `neighbourhoods` | number | neighbourhoods in the group |
| `neighbourhoods_without_branch` | number | neighbourhoods with no physical branch inside their boundaries |
| `population` | number | 2021 Census people in private households (25% sample data) |
| `branches`, `branches_open` | number | All physical branches and the subset whose whole `Hours` field was not `Closed` in the snapshot |
| `branches_per_10k`, `branches_open_per_10k` | number | branches per 10,000 residents |

| Group | 2020 median household income | Neighbourhoods | 2021 population | Branches (open) | Per 10,000 (open only) |
| --- | --- | ---: | ---: | ---: | ---: |
| Lower | At most CAD 79,000 | 54 | 1,017,630 | 35 (32) | 0.344 (0.314) |
| Middle | Over CAD 79,000 through 90,000 | 52 | 927,875 | 31 (28) | 0.334 (0.302) |
| Higher | Over CAD 90,000 | 52 | 815,785 | 34 (34) | 0.417 (0.417) |

Branches are the 100 inventory records with `PhysicalBranch = 1`, joined to the 158-neighbourhood model by `NBHDNo`. Every branch’s neighbourhood name also matches. The cut points are the tertiles of the 158 neighbourhood medians. Four neighbourhoods at CAD 79,000 and seven at CAD 90,000 join the lower of their two adjacent groups. This produces 54, 52 and 52 neighbourhoods. Using strict upper bounds instead would yield rates of 0.365, 0.289 and 0.425. Each published rate is the group’s summed branches divided by its summed population, times 10,000.

Six branches have the whole `Hours` field set to `Closed` in the snapshot. They are Centennial, Dawes Road, Flemingdon Park, Junction Triangle, Pleasant View and Woodside Square. The branch-count comparison includes all 100 physical sites. The `_open` columns count the 94 with a regular schedule, regardless of the particular day or hour. The hours chart below applies a clock to that schedule.

The library cleaner expects the two snapshots retrieved on 18 October 2026 under the filenames `library_branches.csv` and `neighbourhood_profiles_2021.xlsx`. [Official branch inventory CSV](https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/f5aa9b07-da35-45e6-b31f-d6790eb9bd9b/resource/e69b6ebb-8688-4533-8fd9-b63bff1cacdd/download/tpl-branch-general-information-4326.csv) · [Official 158-neighbourhood Census workbook](https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/6e19a90f-971c-46b3-852c-0c48c436d1fc/resource/19d4a806-7385-4889-acf2-256f1e079060/download/nbhd_2021_census_profile_full_158model.xlsx)

## neighbourhood_branch_counts.csv

One row per Toronto neighbourhood, keyed on the City’s 158-neighbourhood model. The 158 rows sum to **100 physical branches**. **69 neighbourhoods** have `physical_branches = 0`.

| Column | Type | Meaning |
| --- | --- | --- |
| `neighbourhood_id` | Integer | City neighbourhood number in the Census profile, matched to `NBHDNo` in the branch inventory. |
| `neighbourhood_name` | Text | City neighbourhood name from the profile. |
| `physical_branches` | Integer | Number of distinct physical branches located inside that neighbourhood, including branches marked closed in the snapshot. |
| `income_group` | Text | Lower, Middle or Higher, derived from that neighbourhood’s 2020 median household income using the cut points above. This is the join key to `income_group` in `library_rates.csv`. |

For example, Harbourfront-CityPlace (165) contains Fort York branch and is in the Middle group. Adjacent Fort York-Liberty Village (163) has zero physical branches in the inventory and is in the Higher group. After choosing either place, **Compare this income group** opens its group in the rates chart. Each rate describes the whole group. The lookup gives no estimate of walking time or of the residents who use a particular branch.

## branch_hours.csv

The October 18, 2026 branch inventory lists regular opening and closing times in its `Hours` field. The export expands those strings into 704 rows for 100 physical branches across seven days. It includes 651 scheduled intervals, 11 records for regularly closed days and 42 records for the six branches listed as closed throughout the snapshot. Todmorden Room has two separate intervals on Tuesday, Wednesday, Thursday and Saturday. The gaps between its shifts remain closed.

| Column | Type | Meaning |
| --- | --- | --- |
| `branch_code`, `branch_name` | Text | Inventory identifier and published branch name. Count distinct codes when counting open doors. |
| `neighbourhood_id`, `neighbourhood_name` | Integer, text | City neighbourhood containing the branch, matched by its inventory `NBHDNo`. |
| `income_group` | Text | Lower, Middle or Higher, using the branch neighbourhood’s 2020 median household income. |
| `day` | Text | Three-letter day from `Mon` through `Sun`. The chart presents the five weekdays. |
| `opens`, `closes` | Time or empty | Toronto local time in 24-hour `HH:MM` format. A branch counts from its opening minute up to, but excluding, its closing minute. Both cells are empty on closure rows. |
| `status` | Text | `scheduled` marks an interval. `closed_day` marks a regular day off. `closed_snapshot` marks a branch whose entire inventory schedule reads `Closed`. |
| `note` | Text or empty | Records a source anomaly where relevant. Victoria Village’s Thursday opening is printed as 12:30 a.m. and retained as `00:30`. |

The chart shows Monday through Friday from 4 p.m. to 8:30 p.m. Toronto time. For each weekday and time, it counts distinct scheduled branches in each income group, divides by that group’s 2021 private-household population and multiplies by 10,000. The denominator matches the preceding branch-count comparison. The citywide total is the sum of branch counts across the three groups. The CSV also retains daytime and weekend intervals.

| Friday in Toronto | Lower | Middle | Higher | Citywide scheduled branches |
| --- | ---: | ---: | ---: | ---: |
| 4 p.m. | 32 | 28 | 33 | 93 |
| 5 p.m. | 28 | 19 | 24 | 71 |
| 6 p.m. | 20 | 8 | 9 | 37 |

The seven branches outside the 4 p.m. count comprise the six closed throughout the snapshot and Todmorden Room, which lists Friday as a regularly closed day. For the two addresses in the story, Fort York’s listed Friday hours end at 5 p.m. and Toronto Reference Library’s at 8:30 p.m.

At 6 p.m. on Friday, the population-adjusted rates are 0.197, 0.086 and 0.110 scheduled branches per 10,000 residents for the Lower, Middle and Higher groups. The Lower group now exceeds the Higher group. At 6 p.m. on each of Monday through Thursday the Higher group still exceeds the Lower group. The weekday and time are part of the finding.

## Route geometry

[route-geometry.js](../js/route-geometry.js) holds a static snapshot of three exports. [motion.js](../js/motion.js) draws them for the Fort York and Queens Quay scenes: the two neighbourhood outlines, the boundary segment traced between them and the 509 streetcar line. Coordinates are WGS84 longitude and latitude from City of Toronto GIS services. No other processing is applied.

| Export | Source layer | Query and selection |
| --- | --- | --- |
| `neighbouringAreas` | [Neighbourhood 2022, 158-model](https://gis.toronto.ca/arcgis/rest/services/cot_geospatial26/FeatureServer/71) | `AREA_SHORT_CODE IN ('163','165')` with `outSR=4326`, `maxAllowableOffset=0.0001` and `geometryPrecision=5`. Each outline is the returned ring in reverse order: 163 is Fort York-Liberty Village and 165 is Harbourfront-CityPlace. |
| `sharedBoundary` | Derived | Points 66 to 69 of the area 163 outline, the run from the lakeshore to Bathurst near the Fort York branch. |
| `harbourfrontLine` | [TTC Streetcar Route](https://gis.toronto.ca/arcgis/rest/services/cot_geospatial7/FeatureServer/12) | `ROUTE_SHORT_NAME='509'` with `outSR=4326`, `maxAllowableOffset=0.00004` and `geometryPrecision=5`. The line is points 14 to 31 of the first returned path, eastbound from Fleet Street at Bathurst along Queens Quay to the Union loop. |

On 30 November 2026 these queries returned the embedded coordinates exactly.

## Sources

The first three sources in the table are [City of Toronto Open Data](https://open.toronto.ca/) datasets published under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). The neighbourhood boundaries and the 509 route come from the City’s public GIS services. The route layer is built from Toronto Transit Commission data. Neither GIS service states a licence.

| Data | Years | Link |
|---|---|---|
| Operating budget | 2025 approved | [Budget - Operating Budget Program Summary by Expenditure Category](https://open.toronto.ca/dataset/budget-operating-budget-program-summary-by-expenditure-category/) |
| Library branch inventory | Downloaded October 2026 | [Library Branch General Information](https://open.toronto.ca/dataset/library-branch-general-information/) |
| Neighbourhood Profiles | 2021 Census population, 2020 household income | [Neighbourhood Profiles](https://open.toronto.ca/dataset/neighbourhood-profiles/) |
| Neighbourhood boundaries | 158-neighbourhood model; snapshot matched 30 November 2026 | [Neighbourhood 2022 layer](https://gis.toronto.ca/arcgis/rest/services/cot_geospatial26/FeatureServer/71) |
| TTC streetcar routes | Route 509 Harbourfront; snapshot matched 30 November 2026 | [TTC Streetcar Route layer](https://gis.toronto.ca/arcgis/rest/services/cot_geospatial7/FeatureServer/12) |

## Limitations

- The 2025 budget describes approved amounts for eight programs. The spending lines give no branch-level allocation or evidence that a particular budget item caused a change in hours.
- The comparisons combine October 2026 schedules and physical branch locations with 2021 population and 2020 neighbourhood median household income. Income groups describe areas and cannot identify an individual library user’s income.
- The schedule records regular listed hours. Holiday schedules, unexpected closures, waiting times, capacity and actual visits are outside the data.
- Census boundaries determine where a branch is counted. Residents can cross those lines. The data do not measure which branch is nearest or how long it takes to reach.
