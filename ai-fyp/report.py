from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


Detection = Dict[str, Any]


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except Exception:
        return default


def _ensure_parent_dir(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)


def _make_image_flowable(
    image_path: Union[str, Path],
    *,
    max_width: float,
    max_height: float,
) -> "Paragraph | Image":
    p = Path(image_path)
    if not p.exists():
        return Paragraph(f"<i>Image not found:</i> {p}", getSampleStyleSheet()["BodyText"])

    img = Image(str(p))
    iw = float(getattr(img, "imageWidth", 1.0) or 1.0)
    ih = float(getattr(img, "imageHeight", 1.0) or 1.0)

    scale = min(max_width / iw, max_height / ih, 1.0)
    img.drawWidth = iw * scale
    img.drawHeight = ih * scale
    return img


def _normalize_detection(det: Detection) -> Tuple[str, float]:
    cls = det.get("class") or det.get("class_name") or det.get("label") or "unknown"
    conf = _safe_float(det.get("confidence"), 0.0)
    return str(cls), conf


def _build_damages_table(
    new_damages: Sequence[Detection],
    existing_damages: Sequence[Detection],
    *,
    styles: dict[str, ParagraphStyle],
) -> Table:
    header = [
        Paragraph("<b>Damage type</b>", styles["TableHeader"]),
        Paragraph("<b>Confidence</b>", styles["TableHeader"]),
        Paragraph("<b>Status</b>", styles["TableHeader"]),
    ]

    rows: List[List[Any]] = [header]

    def add_rows(items: Sequence[Detection], status: str) -> None:
        for d in items:
            cls, conf = _normalize_detection(d)
            rows.append(
                [
                    Paragraph(cls, styles["TableCell"]),
                    Paragraph(f"{conf:.2f}", styles["TableCell"]),
                    Paragraph(status, styles["TableCell"]),
                ]
            )

    new_sorted = sorted(new_damages, key=lambda d: _safe_float(d.get("confidence"), 0.0), reverse=True)
    existing_sorted = sorted(
        existing_damages, key=lambda d: _safe_float(d.get("confidence"), 0.0), reverse=True
    )

    add_rows(new_sorted, "NEW")
    add_rows(existing_sorted, "EXISTING")

    col_widths = [3.2 * inch, 1.2 * inch, 1.3 * inch]
    table = Table(rows, colWidths=col_widths, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F2F2F2")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.black),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (1, 1), (1, -1), "RIGHT"),
                ("ALIGN", (2, 1), (2, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DDDDDD")),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
                ("TOPPADDING", (0, 0), (-1, 0), 8),
                ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
                ("TOPPADDING", (0, 1), (-1, -1), 6),
            ]
        )
    )
    return table


def generate_report(
    before_image_path: Union[str, Path],
    after_image_path: Union[str, Path],
    annotated_image_path: Union[str, Path],
    new_damages: Optional[Sequence[Detection]] = None,
    existing_damages: Optional[Sequence[Detection]] = None,
    output_pdf_path: Optional[Union[str, Path]] = None,
) -> str:
    """Generate a professional car damage inspection PDF report.

    The PDF includes:
    - Title: Car Damage Inspection Report
    - Before image
    - After image
    - AI annotated image (damage highlighted)
    - Table of damages: Damage type, Confidence, Status (NEW/EXISTING)

    Args:
        before_image_path: path to before image.
        after_image_path: path to after image.
        annotated_image_path: path to AI annotated image.
        new_damages: list of detections considered NEW.
        existing_damages: list of detections considered EXISTING.
        output_pdf_path: output PDF path; if omitted, saved under ai-fyp/output/.

    Returns:
        Absolute path to the saved PDF.

    Backward compatibility:
        If called as generate_report(before, after, result, damages, "out.pdf"),
        the 5th positional argument is treated as output path and all damages are
        marked as NEW.
    """

    if isinstance(existing_damages, (str, Path)) and output_pdf_path is None:
        output_pdf_path = existing_damages
        existing_damages = []

    new_damages = list(new_damages or [])
    existing_damages = list(existing_damages or [])

    base_dir = Path(__file__).resolve().parent
    if output_pdf_path is None:
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        output_pdf_path = base_dir / "output" / f"damage_report_{ts}.pdf"

    out_path = Path(output_pdf_path)
    if not out_path.is_absolute():
        out_path = (base_dir / out_path).resolve()
    _ensure_parent_dir(out_path)

    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="SectionHeading",
            parent=styles["Heading2"],
            spaceBefore=10,
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Subtle",
            parent=styles["BodyText"],
            textColor=colors.HexColor("#555555"),
            fontSize=9,
        )
    )
    styles.add(
        ParagraphStyle(
            name="TableHeader",
            parent=styles["BodyText"],
            fontSize=9,
            leading=11,
        )
    )
    styles.add(
        ParagraphStyle(
            name="TableCell",
            parent=styles["BodyText"],
            fontSize=9,
            leading=11,
        )
    )

    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title="Car Damage Inspection Report",
        author="AI Damage Detection",
    )

    story: List[Any] = []

    story.append(Paragraph("Car Damage Inspection Report", styles["Title"]))
    story.append(
        Paragraph(
            f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
            styles["Subtle"],
        )
    )
    story.append(Spacer(1, 0.25 * inch))

    story.append(Paragraph("Images", styles["SectionHeading"]))
    max_img_h = 3.1 * inch
    half_w = (doc.width - 0.2 * inch) / 2.0

    before_img = _make_image_flowable(before_image_path, max_width=half_w, max_height=max_img_h)
    after_img = _make_image_flowable(after_image_path, max_width=half_w, max_height=max_img_h)

    images_table = Table(
        [
            [
                Paragraph("<b>Before</b>", styles["BodyText"]),
                Paragraph("<b>After</b>", styles["BodyText"]),
            ],
            [before_img, after_img],
        ],
        colWidths=[half_w, half_w],
        hAlign="LEFT",
    )
    images_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 6),
                ("TOPPADDING", (0, 0), (-1, 0), 0),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(images_table)
    story.append(Spacer(1, 0.2 * inch))

    story.append(Paragraph("AI annotated image", styles["SectionHeading"]))
    annotated = _make_image_flowable(
        annotated_image_path,
        max_width=doc.width,
        max_height=4.2 * inch,
    )
    story.append(annotated)
    story.append(Spacer(1, 0.25 * inch))

    story.append(Paragraph("Damage Assessment", styles["SectionHeading"]))
    if not new_damages and not existing_damages:
        story.append(Paragraph("No damages were provided for this report.", styles["BodyText"]))
    else:
        story.append(_build_damages_table(new_damages, existing_damages, styles=styles))

    doc.build(story)
    return str(out_path)