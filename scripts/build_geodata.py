"""Build the compact country geometry used by the globe and the 2D map.

Input : Natural Earth 1:50m admin-0 countries GeoJSON v5 (public domain).
Output: frontend/public/geo/countries.json — [{id, iso2, name, rings: [[lon,lat,...flat]]}]

Border reference (documented in README): Natural Earth admin-0, adjusted so that it follows the
positions of the United Nations General Assembly wherever Natural Earth's default "de facto" view differs:
  * Crimea is attributed to Ukraine (UN GA resolution 68/262).
  * Western Sahara is a separate Non-Self-Governing Territory (UN list of NSGTs), not part of Morocco.
Other disputed areas that Natural Earth already draws as separate features (Kashmir region, Northern Cyprus,
Somaliland, Kosovo, Taiwan, Palestine...) stay separate, neutral and non-playable.

Coordinates are rounded to 0.01° (~1 km): invisible at globe scale, keeps the file small.
Requires: shapely (`pip install shapely`, build-time only).
Usage : python scripts/build_geodata.py <ne_50m_admin_0_countries.geojson> <out.json>
"""
import json
import sys

from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union

# Crimea peninsula bounding area: south of the Perekop isthmus (46.2°N) and west of the Kerch strait.
CRIMEA_BOX = box(32.3, 44.3, 36.66, 46.2)
# Western Sahara: south of 27°40'N and west of 8°40'W.
WSAHARA_BOX = box(-18.0, 20.0, -8.666, 27.667)


def un_adjust(geoms):
    """Apply the UN-reference corrections described in the module docstring."""
    if "RUS" in geoms and "UKR" in geoms:
        crimea = geoms["RUS"].intersection(CRIMEA_BOX)
        geoms["RUS"] = geoms["RUS"].difference(CRIMEA_BOX)
        geoms["UKR"] = unary_union([geoms["UKR"], crimea])
    if "MAR" in geoms and "SAH" in geoms:
        # The territory's northern limit is the 27°40'N parallel (UN maps); NE's default only keeps
        # the eastern strip as "SAH", so we rebuild the full territory and remove it from Morocco.
        western = geoms["MAR"].intersection(WSAHARA_BOX)
        geoms["SAH"] = unary_union([geoms["SAH"], western])
        geoms["MAR"] = geoms["MAR"].difference(WSAHARA_BOX)
    return geoms


def to_rings(geom):
    polys = mapping(geom)["coordinates"] if geom.geom_type == "MultiPolygon" else [mapping(geom)["coordinates"]]
    rings = []
    for poly in polys:
        flat, prev = [], None
        for lon, lat, *_ in poly[0]:  # outer ring only; holes are tiny lakes, irrelevant here
            p = (round(lon, 2), round(lat, 2))
            if p != prev:
                flat.extend(p)
                prev = p
        if len(flat) >= 8:
            rings.append(flat)
    return rings


def main(src, dst):
    with open(src, encoding="utf-8") as f:
        data = json.load(f)
    meta, geoms = {}, {}
    for feat in data["features"]:
        p = feat["properties"]
        cid = p["ADM0_A3"]
        meta[cid] = {"iso2": p.get("ISO_A2_EH") or p.get("ISO_A2"), "name": p["NAME_EN"]}
        geoms[cid] = shape(feat["geometry"]).buffer(0)
    geoms = un_adjust(geoms)
    out = [{"id": cid, **meta[cid], "rings": to_rings(g)} for cid, g in geoms.items() if not g.is_empty]
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print(f"{len(out)} countries -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
