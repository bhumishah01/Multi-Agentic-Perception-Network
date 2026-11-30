from __future__ import annotations

from collections import defaultdict


class EvidenceAgent:
    """Build a privacy-aware, source-addressable evidence bundle."""

    def __init__(self, observations: list[dict]) -> None:
        self.observations = observations

    def bundle(self, entity_tracks: list[str], start: float, end: float,
               max_crops_per_camera: int = 3, message_ids: list[str] | None = None,
               allow_crops: bool = True) -> dict:
        wanted = set(entity_tracks)
        eligible = [item for item in self.observations
                    if f"{item['camera_id']}:{item['local_track_id']}" in wanted
                    and start <= item["store_ts"] <= end]
        by_camera: dict[str, list[dict]] = defaultdict(list)
        for item in eligible:
            by_camera[item["camera_id"]].append(item)

        crops, thumbnails, clips, paths, sources = {}, {}, {}, {}, {}
        for camera, rows in sorted(by_camera.items()):
            ranked = sorted(rows, key=lambda row: (
                -float(row.get("quality", {}).get("blur", 0)),
                float(row.get("quality", {}).get("occlusion_est", 1))))
            selected = [row["crop_ref"] for row in ranked[:max_crops_per_camera]
                        if row.get("crop_ref")]
            crops[camera] = selected if allow_crops else []
            if selected and allow_crops:
                thumbnails[camera] = selected[0]
            clips[camera] = {
                "start_source_s": min(row["ts_source"] for row in rows),
                "end_source_s": max(row["ts_source"] for row in rows),
                "source_clip_ids": sorted({row.get("source_clip_id", "unknown") for row in rows}),
            }
            paths[camera] = [row.get("foot_floor") or row["foot_px"] for row in rows]
            sources[camera] = sorted({row.get("source_filename", "unknown") for row in rows})

        return {
            "entity_tracks": entity_tracks,
            "window": {"start_store_s": start, "end_store_s": end},
            "crops": crops, "thumbnails": thumbnails, "clips": clips,
            "paths": paths, "source_files": sources,
            "message_ids": list(dict.fromkeys(message_ids or [])),
            "privacy": "role_checked" if allow_crops else "metadata_only",
            "observation_count": len(eligible),
        }
