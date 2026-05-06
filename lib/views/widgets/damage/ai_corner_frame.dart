import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';

/// Four blue scanning corner-brackets used in the camera and AI scan UI.
class AiCornerFrame extends StatelessWidget {
  final Widget? child;
  final Color color;
  final double cornerSize;
  final double thickness;
  final EdgeInsetsGeometry padding;

  const AiCornerFrame({
    super.key,
    this.child,
    this.color = AppColors.primary,
    this.cornerSize = 36,
    this.thickness = 4,
    this.padding = const EdgeInsets.all(12),
  });

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        if (child != null) Positioned.fill(child: child!),
        Positioned.fill(
          child: Padding(
            padding: padding,
            child: CustomPaint(
              painter: _CornerPainter(
                color: color,
                cornerSize: cornerSize,
                thickness: thickness,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _CornerPainter extends CustomPainter {
  final Color color;
  final double cornerSize;
  final double thickness;
  _CornerPainter({
    required this.color,
    required this.cornerSize,
    required this.thickness,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = thickness
      ..strokeCap = StrokeCap.round;
    final r = 12.0;
    final cs = cornerSize;
    // top-left
    final tl = Path()
      ..moveTo(0, cs)
      ..lineTo(0, r)
      ..arcToPoint(Offset(r, 0), radius: Radius.circular(r))
      ..lineTo(cs, 0);
    // top-right
    final tr = Path()
      ..moveTo(size.width - cs, 0)
      ..lineTo(size.width - r, 0)
      ..arcToPoint(Offset(size.width, r), radius: Radius.circular(r))
      ..lineTo(size.width, cs);
    // bottom-right
    final br = Path()
      ..moveTo(size.width, size.height - cs)
      ..lineTo(size.width, size.height - r)
      ..arcToPoint(Offset(size.width - r, size.height), radius: Radius.circular(r))
      ..lineTo(size.width - cs, size.height);
    // bottom-left
    final bl = Path()
      ..moveTo(cs, size.height)
      ..lineTo(r, size.height)
      ..arcToPoint(Offset(0, size.height - r), radius: Radius.circular(r))
      ..lineTo(0, size.height - cs);
    canvas.drawPath(tl, paint);
    canvas.drawPath(tr, paint);
    canvas.drawPath(br, paint);
    canvas.drawPath(bl, paint);
  }

  @override
  bool shouldRepaint(covariant _CornerPainter old) =>
      old.color != color ||
      old.cornerSize != cornerSize ||
      old.thickness != thickness;
}
