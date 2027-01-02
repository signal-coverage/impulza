# Impulza: a location for each search target

Status: built, not yet verified against the real Places API. Written on 2027-01-02.

**Recommendation:** the Zone field of a new target suggests Argentine places as it is typed. Picking one stores only its Google place id, plus an optional radius. Where the place is gets asked again whenever it is needed.

## 1. Behaviour

| Target                                                         | Where it searches                               |
| -------------------------------------------------------------- | ----------------------------------------------- |
| Free text (no suggestion picked, and every target from before) | `{category} en {zone}, Argentina`, as before    |
| A picked place, no radius                                      | Only inside the place's viewport (a rectangle)  |
| A picked place and a radius (2, 5, 10, 25 or 50 km)            | Only within that distance of the place's centre |

- **Strict radius.** Text Search takes a rectangle, not a circle, in `locationRestriction`. The search sends the smallest rectangle holding the circle, then drops every result farther than the radius, and every result without a position.
- **Fewer results.** Google returns at most 60 places before that filter, so a small radius can yield fewer than 10 candidates.
- **"Inside the zone" is approximate.** A viewport is a rectangle around the place, not its boundary.
- **A place Google no longer has** stops the search for that target with a message. It never falls back to a wider search.

## 2. What is stored

| Data                          | Stored                          | Why                                                                                                                     |
| ----------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Place id                      | Yes, `SearchTarget.zonePlaceId` | [Exempt from caching limits](https://developers.google.com/maps/documentation/places/web-service/policies)              |
| Radius                        | Yes, `SearchTarget.radiusKm`    | The owner's own choice                                                                                                  |
| Latitude, longitude, viewport | No                              | [Cacheable for 30 days at most](https://cloud.google.com/maps-platform/terms/maps-service-terms); asking again is cheap |
| Name and province             | No                              | Nothing in the terms allows it. Read when shown, kept in memory for ten minutes                                         |

The zone's name (`SearchTarget.zone`, copied to each business found) is therefore the owner's own words: after picking a place, **Zone name** starts with what was typed and can be edited. Two namesakes given the same name share one entry in the zone filter.

## 3. Calls and cost

Every call uses the user's own Places key, on the server.

| When                                       | Call                                                                                                                                                    | [Tier](https://developers.google.com/maps/documentation/places/web-service/data-fields) |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Typing, after 3 letters and a 300 ms pause | [Autocomplete](https://developers.google.com/maps/documentation/places/web-service/place-autocomplete), regions of Argentina only, with a session token | Autocomplete requests                                                                   |
| Adding the target                          | Place Details, ends [the session](https://developers.google.com/maps/documentation/places/web-service/session-pricing)                                  | Essentials                                                                              |
| Showing the targets                        | Place Details, once per place per ten minutes                                                                                                           | Essentials                                                                              |
| Each search of a located target            | Place Details, then [Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search)                                      | Essentials, then the tier the search already used                                       |

Google's content is shown with a "Google Maps" credit.

## 4. Data model and deploy

Migration `target_location` adds two nullable columns to `SearchTarget`. The app deploys while it runs, so until the columns exist targets read as free text, free-text targets can still be added, and adding one with a location fails.
