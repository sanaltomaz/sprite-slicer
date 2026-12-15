use image::{imageops, GenericImageView, ImageFormat, ImageReader, RgbaImage};
use std::path::Path;

const MAX_IMAGE_DIMENSION: u32 = 16_384;
const MAX_IMAGE_PIXELS: u64 = 16_384 * 16_384;
const RESERVED_PREFIX_CHARS: &[char] = &['/', '\\', '\0', ':', '*', '?', '"', '<', '>', '|'];

/// Explicit pixel rectangle to export from a spritesheet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceRegion {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

/// Validates that an export filename prefix is non-empty and safe against path traversal.
pub fn validate_export_prefix(prefix: &str) -> Result<&str, String> {
    let trimmed = prefix.trim();
    if trimmed.is_empty() {
        return Err("Export prefix must not be empty.".to_string());
    }
    if trimmed == "." || trimmed == ".." || trimmed.contains("..") {
        return Err("Export prefix must not contain '..' or relative path segments.".to_string());
    }
    if trimmed.chars().any(|ch| RESERVED_PREFIX_CHARS.contains(&ch)) {
        return Err(
            "Export prefix contains invalid path or filename characters.".to_string(),
        );
    }
    Ok(trimmed)
}

fn ensure_output_dir(output_dir: &Path) -> Result<(), String> {
    if output_dir.exists() && !output_dir.is_dir() {
        return Err(format!(
            "Output path '{}' exists and is not a directory.",
            output_dir.display()
        ));
    }
    std::fs::create_dir_all(output_dir).map_err(|err| {
        format!(
            "Failed to create output directory '{}': {err}",
            output_dir.display()
        )
    })
}

/// Validates that `image_path` is a regular file within safe dimension bounds and decodes it to RGBA8.
pub fn load_rgba_image(image_path: &Path) -> Result<RgbaImage, String> {
    if !image_path.is_file() {
        return Err(format!(
            "Spritesheet path '{}' does not exist or is not a regular file.",
            image_path.display()
        ));
    }

    let reader = ImageReader::open(image_path)
        .map_err(|err| {
            format!(
                "Failed to open spritesheet '{}': {err}",
                image_path.display()
            )
        })?
        .with_guessed_format()
        .map_err(|err| {
            format!(
                "Failed to detect image format for '{}': {err}",
                image_path.display()
            )
        })?;

    let (width, height) = reader.into_dimensions().map_err(|err| {
        format!(
            "Failed to read image dimensions for '{}': {err}",
            image_path.display()
        )
    })?;

    let total_pixels = (width as u64).saturating_mul(height as u64);
    if width == 0
        || height == 0
        || width > MAX_IMAGE_DIMENSION
        || height > MAX_IMAGE_DIMENSION
        || total_pixels > MAX_IMAGE_PIXELS
    {
        return Err(format!(
            "Spritesheet dimensions ({width}x{height}) exceed safe processing limits."
        ));
    }

    let dynamic_image = image::open(image_path).map_err(|err| {
        format!(
            "Failed to decode spritesheet '{}': {err}",
            image_path.display()
        )
    })?;

    Ok(dynamic_image.to_rgba8())
}

/// Validates slicing parameters and slices an in-memory RGBA8 image into PNG frames.
///
/// Returns `(exported_count, skipped_count)` on success.
#[allow(clippy::too_many_arguments)]
pub fn slice_rgba_image(
    rgba: &RgbaImage,
    output_dir: &Path,
    prefix: &str,
    tile_w: u32,
    tile_h: u32,
    offset_x: u32,
    offset_y: u32,
    margin_right: u32,
    margin_bottom: u32,
    spacing_x: u32,
    spacing_y: u32,
    skip_empty: bool,
) -> Result<(u32, u32), String> {
    if tile_w == 0 || tile_h == 0 {
        return Err("Tile width and height must be greater than zero.".to_string());
    }

    let trimmed_prefix = validate_export_prefix(prefix)?;

    let (img_w, img_h) = rgba.dimensions();
    let bound_x = img_w.checked_sub(margin_right).ok_or_else(|| {
        "Offset, margin, and tile dimensions exceed source image bounds.".to_string()
    })?;
    let bound_y = img_h.checked_sub(margin_bottom).ok_or_else(|| {
        "Offset, margin, and tile dimensions exceed source image bounds.".to_string()
    })?;

    let first_x_fits = matches!(offset_x.checked_add(tile_w), Some(end_x) if end_x <= bound_x);
    let first_y_fits = matches!(offset_y.checked_add(tile_h), Some(end_y) if end_y <= bound_y);

    if !first_x_fits || !first_y_fits {
        return Err("Offset, margin, and tile dimensions exceed source image bounds.".to_string());
    }

    ensure_output_dir(output_dir)?;

    let step_x = tile_w.checked_add(spacing_x);
    let step_y = tile_h.checked_add(spacing_y);

    let mut exported_count: u32 = 0;
    let mut skipped_count: u32 = 0;

    let mut y = offset_y;
    while matches!(y.checked_add(tile_h), Some(end_y) if end_y <= bound_y) {
        let mut x = offset_x;
        while matches!(x.checked_add(tile_w), Some(end_x) if end_x <= bound_x) {
            export_region_frame(
                rgba,
                SliceRegion {
                    x,
                    y,
                    w: tile_w,
                    h: tile_h,
                },
                output_dir,
                trimmed_prefix,
                skip_empty,
                &mut exported_count,
                &mut skipped_count,
            )?;

            match step_x.and_then(|step| x.checked_add(step)) {
                Some(next_x) => x = next_x,
                None => break,
            }
        }

        match step_y.and_then(|step| y.checked_add(step)) {
            Some(next_y) => y = next_y,
            None => break,
        }
    }

    Ok((exported_count, skipped_count))
}

fn export_region_frame(
    rgba: &RgbaImage,
    region: SliceRegion,
    output_dir: &Path,
    trimmed_prefix: &str,
    skip_empty: bool,
    exported_count: &mut u32,
    skipped_count: &mut u32,
) -> Result<(), String> {
    let sub = imageops::crop_imm(rgba, region.x, region.y, region.w, region.h);

    if skip_empty && sub.pixels().all(|(_, _, pixel)| pixel[3] == 0) {
        *skipped_count = skipped_count.saturating_add(1);
    } else {
        let filename = format!("{trimmed_prefix}_{:03}.png", *exported_count);
        let out_path = output_dir.join(filename);
        sub.to_image()
            .save_with_format(&out_path, ImageFormat::Png)
            .map_err(|err| format!("Failed to write frame '{}': {err}", out_path.display()))?;
        *exported_count = exported_count.saturating_add(1);
    }

    Ok(())
}

/// Validates and slices explicit regions (potentially of mixed sizes) from an in-memory RGBA8 image.
pub fn slice_rgba_regions(
    rgba: &RgbaImage,
    output_dir: &Path,
    prefix: &str,
    regions: &[SliceRegion],
    skip_empty: bool,
) -> Result<(u32, u32), String> {
    if regions.is_empty() {
        return Err("No regions selected for export.".to_string());
    }

    let trimmed_prefix = validate_export_prefix(prefix)?;

    let (img_w, img_h) = rgba.dimensions();
    for region in regions {
        if region.w == 0 || region.h == 0 {
            return Err("Selected region width and height must be greater than zero.".to_string());
        }
        let fits_x = matches!(region.x.checked_add(region.w), Some(end_x) if end_x <= img_w);
        let fits_y = matches!(region.y.checked_add(region.h), Some(end_y) if end_y <= img_h);
        if !fits_x || !fits_y {
            return Err("Selected region exceeds source image bounds.".to_string());
        }
    }

    ensure_output_dir(output_dir)?;

    let mut exported_count: u32 = 0;
    let mut skipped_count: u32 = 0;

    for &region in regions {
        export_region_frame(
            rgba,
            region,
            output_dir,
            trimmed_prefix,
            skip_empty,
            &mut exported_count,
            &mut skipped_count,
        )?;
    }

    Ok((exported_count, skipped_count))
}

/// Loads an image file from disk and slices explicit regions into sequential PNG frames.
pub fn slice_spritesheet_regions(
    image_path: &Path,
    output_dir: &Path,
    prefix: &str,
    regions: &[SliceRegion],
    skip_empty: bool,
) -> Result<(u32, u32), String> {
    if regions.is_empty() {
        return Err("No regions selected for export.".to_string());
    }
    validate_export_prefix(prefix)?;

    let rgba = load_rgba_image(image_path)?;
    slice_rgba_regions(&rgba, output_dir, prefix, regions, skip_empty)
}

/// Loads an image file from disk, normalizes it to RGBA8, and slices it into PNG frames.
#[allow(clippy::too_many_arguments)]
pub fn slice_spritesheet_file(
    image_path: &Path,
    output_dir: &Path,
    prefix: &str,
    tile_w: u32,
    tile_h: u32,
    offset_x: u32,
    offset_y: u32,
    margin_right: u32,
    margin_bottom: u32,
    spacing_x: u32,
    spacing_y: u32,
    skip_empty: bool,
) -> Result<(u32, u32), String> {
    if tile_w == 0 || tile_h == 0 {
        return Err("Tile width and height must be greater than zero.".to_string());
    }
    validate_export_prefix(prefix)?;

    let rgba = load_rgba_image(image_path)?;

    slice_rgba_image(
        &rgba,
        output_dir,
        prefix,
        tile_w,
        tile_h,
        offset_x,
        offset_y,
        margin_right,
        margin_bottom,
        spacing_x,
        spacing_y,
        skip_empty,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;
    use std::path::PathBuf;

    struct TempTestDir {
        path: PathBuf,
    }

    impl TempTestDir {
        fn new(test_name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("sprite_slicer_test_{test_name}"));
            let _ = std::fs::remove_dir_all(&path);
            Self { path }
        }
    }

    impl Drop for TempTestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn test_basic_slicing_without_filter() {
        let dir = TempTestDir::new("basic_slicing");
        let rgba = RgbaImage::from_pixel(128, 128, Rgba([255, 0, 0, 255]));

        let (exported, skipped) =
            slice_rgba_image(&rgba, &dir.path, "hero", 64, 64, 0, 0, 0, 0, 0, 0, false)
                .expect("slicing should succeed");

        assert_eq!(exported, 4);
        assert_eq!(skipped, 0);
        for index in 0..4 {
            assert!(dir.path.join(format!("hero_{index:03}.png")).exists());
        }
    }

    #[test]
    fn test_skip_empty_preserves_gapless_numbering() {
        let dir_filtered = TempTestDir::new("skip_empty_true");
        let dir_unfiltered = TempTestDir::new("skip_empty_false");

        let mut rgba = RgbaImage::from_pixel(128, 64, Rgba([0, 0, 0, 0]));
        rgba.put_pixel(10, 10, Rgba([10, 20, 30, 255]));

        let (exported_filtered, skipped_filtered) = slice_rgba_image(
            &rgba,
            &dir_filtered.path,
            "tile",
            64,
            64,
            0,
            0,
            0,
            0,
            0,
            0,
            true,
        )
        .expect("filtered slicing should succeed");

        assert_eq!(exported_filtered, 1);
        assert_eq!(skipped_filtered, 1);
        assert!(dir_filtered.path.join("tile_000.png").exists());
        assert!(!dir_filtered.path.join("tile_001.png").exists());

        let (exported_all, skipped_all) = slice_rgba_image(
            &rgba,
            &dir_unfiltered.path,
            "tile",
            64,
            64,
            0,
            0,
            0,
            0,
            0,
            0,
            false,
        )
        .expect("unfiltered slicing should succeed");

        assert_eq!(exported_all, 2);
        assert_eq!(skipped_all, 0);
        assert!(dir_unfiltered.path.join("tile_000.png").exists());
        assert!(dir_unfiltered.path.join("tile_001.png").exists());
    }

    #[test]
    fn test_offset_spacing_and_partial_remainder() {
        let dir = TempTestDir::new("offset_spacing");
        let mut rgba = RgbaImage::from_pixel(25, 25, Rgba([0, 0, 0, 0]));
        rgba.put_pixel(2, 3, Rgba([255, 100, 50, 255]));
        rgba.put_pixel(12, 3, Rgba([50, 200, 255, 255]));

        let (exported, skipped) =
            slice_rgba_image(&rgba, &dir.path, "cell", 8, 8, 2, 3, 0, 0, 2, 2, true)
                .expect("offset/spacing slicing should succeed");

        assert_eq!(exported, 2);
        assert_eq!(skipped, 2);

        let frame_0 = image::open(dir.path.join("cell_000.png"))
            .expect("frame 0 should open")
            .to_rgba8();
        let frame_1 = image::open(dir.path.join("cell_001.png"))
            .expect("frame 1 should open")
            .to_rgba8();

        assert_eq!(*frame_0.get_pixel(0, 0), Rgba([255, 100, 50, 255]));
        assert_eq!(*frame_1.get_pixel(0, 0), Rgba([50, 200, 255, 255]));
    }

    #[test]
    fn test_right_and_bottom_margins_exclude_trailing_tiles() {
        let dir = TempTestDir::new("right_bottom_margins");
        // 128x128 sheet of 64x64 tiles, inset by 8px on right and bottom -> only 1x1 fits
        let rgba = RgbaImage::from_pixel(128, 128, Rgba([255, 255, 255, 255]));

        let (exported, skipped) =
            slice_rgba_image(&rgba, &dir.path, "bounded", 64, 64, 0, 0, 8, 8, 0, 0, false)
                .expect("bounded slicing should succeed");

        assert_eq!(exported, 1);
        assert_eq!(skipped, 0);
        assert!(dir.path.join("bounded_000.png").exists());
        assert!(!dir.path.join("bounded_001.png").exists());

        let too_large_margin =
            slice_rgba_image(&rgba, &dir.path, "err", 64, 64, 0, 0, 65, 0, 0, 0, false);
        assert!(too_large_margin.is_err());
    }

    #[test]
    fn test_error_edge_cases() {
        let dir = TempTestDir::new("error_edge_cases");
        let rgba = RgbaImage::from_pixel(32, 32, Rgba([255, 255, 255, 255]));

        let zero_tile = slice_rgba_image(&rgba, &dir.path, "err", 0, 16, 0, 0, 0, 0, 0, 0, true);
        assert!(zero_tile.is_err());
        assert!(!dir.path.exists());

        let out_of_bounds =
            slice_rgba_image(&rgba, &dir.path, "err", 16, 16, 40, 0, 0, 0, 0, 0, true);
        assert!(out_of_bounds.is_err());
        assert!(!dir.path.exists());

        let overflow_offset =
            slice_rgba_image(&rgba, &dir.path, "err", 16, 16, u32::MAX, 0, 0, 0, 0, 0, true);
        assert!(overflow_offset.is_err());
        assert!(!dir.path.exists());
    }

    #[test]
    fn test_slice_mixed_size_regions_and_skip_empty() {
        let dir = TempTestDir::new("mixed_regions");
        let mut rgba = RgbaImage::from_pixel(128, 64, Rgba([0, 0, 0, 0]));
        // Region 0: 16x16 at (0, 0)
        rgba.put_pixel(4, 4, Rgba([255, 50, 50, 255]));
        // Region 1: 32x16 at (32, 0) -> left transparent to test skip_empty
        // Region 2: 64x32 at (0, 32)
        rgba.put_pixel(10, 40, Rgba([50, 200, 100, 255]));

        let regions = vec![
            SliceRegion {
                x: 0,
                y: 0,
                w: 16,
                h: 16,
            },
            SliceRegion {
                x: 32,
                y: 0,
                w: 32,
                h: 16,
            },
            SliceRegion {
                x: 0,
                y: 32,
                w: 64,
                h: 32,
            },
        ];

        let (exported, skipped) =
            slice_rgba_regions(&rgba, &dir.path, "mix", &regions, true).expect("should succeed");
        assert_eq!(exported, 2);
        assert_eq!(skipped, 1);

        let frame_0 = image::open(dir.path.join("mix_000.png"))
            .expect("frame 0 should open")
            .to_rgba8();
        let frame_1 = image::open(dir.path.join("mix_001.png"))
            .expect("frame 1 should open")
            .to_rgba8();
        assert_eq!(frame_0.dimensions(), (16, 16));
        assert_eq!(frame_1.dimensions(), (64, 32));
    }

    #[test]
    fn test_slice_regions_error_edge_cases() {
        let dir = TempTestDir::new("regions_errors");
        let rgba = RgbaImage::from_pixel(64, 64, Rgba([255, 255, 255, 255]));

        let empty_err = slice_rgba_regions(&rgba, &dir.path, "mix", &[], true);
        assert!(empty_err.is_err());
        assert!(!dir.path.exists());

        let oob_err = slice_rgba_regions(
            &rgba,
            &dir.path,
            "mix",
            &[SliceRegion {
                x: 48,
                y: 0,
                w: 32,
                h: 16,
            }],
            true,
        );
        assert!(oob_err.is_err());
        assert!(!dir.path.exists());
    }

    #[test]
    fn test_prefix_sanitization_rejects_path_traversal() {
        let dir = TempTestDir::new("prefix_traversal");
        let rgba = RgbaImage::from_pixel(32, 32, Rgba([255, 255, 255, 255]));

        for bad_prefix in ["", "   ", ".", "..", "../evil", "sub/dir", r"sub\dir", "bad:name"] {
            let res = slice_rgba_image(&rgba, &dir.path, bad_prefix, 16, 16, 0, 0, 0, 0, 0, 0, true);
            assert!(res.is_err(), "expected prefix '{bad_prefix}' to fail");
            assert!(!dir.path.exists());
        }
    }

    #[test]
    fn test_load_rgba_image_rejects_missing_file() {
        let missing = std::env::temp_dir().join("sprite_slicer_nonexistent_test_file.png");
        let err = load_rgba_image(&missing).expect_err("missing file must fail");
        assert!(err.contains("does not exist"));
    }
}
