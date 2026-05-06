import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';

import '../../../../config/theme/app_colors.dart';
import '../../../../core/constants/app_sizes.dart';
import '../../../../models/enums.dart';

/// Full-screen UX overlay while inspection photos are uploaded and analyzed
/// on the server. Phase copy is illustrative only; detections come from the
/// backend response, not from this widget.
///
/// Uses [showGeneralDialog] semantics so it sits above the inspection screen.
class AiProcessingOverlay extends StatefulWidget {
  final Map<InspectionAngle, File> images;

  const AiProcessingOverlay({super.key, required this.images});

  @override
  State<AiProcessingOverlay> createState() => _AiProcessingOverlayState();
}

class _AiProcessingOverlayState extends State<AiProcessingOverlay>
    with TickerProviderStateMixin {
  static const List<_Phase> _phases = [
    _Phase('Loading vision model', Icons.auto_awesome, Duration(milliseconds: 700)),
    _Phase('Scanning photos for damage', Icons.center_focus_strong_outlined, Duration(milliseconds: 1400)),
    _Phase('Classifying severity', Icons.bubble_chart_outlined, Duration(milliseconds: 900)),
    _Phase('Generating inspection report', Icons.fact_check_outlined, Duration(milliseconds: 800)),
  ];

  late final AnimationController _scan =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))
        ..repeat();
  late final AnimationController _bgPulse =
      AnimationController(vsync: this, duration: const Duration(seconds: 4))
        ..repeat();

  int _phase = 0;
  Timer? _phaseTimer;
  int _angleIndex = 0;
  Timer? _angleTimer;

  @override
  void initState() {
    super.initState();
    _scheduleNextPhase();
    _angleTimer = Timer.periodic(const Duration(milliseconds: 700), (_) {
      if (!mounted) return;
      final keys = widget.images.keys.toList();
      if (keys.isEmpty) return;
      setState(() => _angleIndex = (_angleIndex + 1) % keys.length);
    });
  }

  void _scheduleNextPhase() {
    _phaseTimer?.cancel();
    _phaseTimer = Timer(_phases[_phase].duration, () {
      if (!mounted) return;
      if (_phase < _phases.length - 1) {
        setState(() => _phase++);
        _scheduleNextPhase();
      }
    });
  }

  @override
  void dispose() {
    _phaseTimer?.cancel();
    _angleTimer?.cancel();
    _scan.dispose();
    _bgPulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final keys = widget.images.keys.toList();
    final activeKey = keys.isEmpty ? null : keys[_angleIndex];
    final activeFile = activeKey == null ? null : widget.images[activeKey];

    return PopScope(
      canPop: false,
      child: Material(
        color: cs.surface.withValues(alpha: 0.96),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(AppSizes.pagePadding),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: AppSizes.lg),
                _Header(bgPulse: _bgPulse),
                const SizedBox(height: AppSizes.xl),
                Expanded(
                  child: Center(
                    child: _ScanFrame(
                      image: activeFile,
                      label: activeKey?.label ?? 'Photo',
                      scan: _scan,
                    ),
                  ),
                ),
                const SizedBox(height: AppSizes.lg),
                _PhaseList(active: _phase, phases: _phases),
                const SizedBox(height: AppSizes.lg),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Phase {
  final String label;
  final IconData icon;
  final Duration duration;
  const _Phase(this.label, this.icon, this.duration);
}

class _Header extends StatelessWidget {
  final Animation<double> bgPulse;
  const _Header({required this.bgPulse});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AnimatedBuilder(
      animation: bgPulse,
      builder: (context, _) {
        final t = (sin(bgPulse.value * 2 * pi) + 1) / 2;
        return Column(
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: [
                    AppColors.primary,
                    Color.lerp(AppColors.primary, AppColors.secondary, t)!,
                  ],
                ),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primary.withValues(alpha: 0.35),
                    blurRadius: 24,
                  ),
                ],
              ),
              child: const Icon(Icons.auto_awesome,
                  color: Colors.white, size: 30),
            ),
            const SizedBox(height: AppSizes.md),
            Text('AI inspection in progress',
                style: theme.textTheme.titleLarge),
            const SizedBox(height: 4),
            Text(
              'Hang tight while we analyze your photos\u2026',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        );
      },
    );
  }
}

class _ScanFrame extends StatelessWidget {
  final File? image;
  final String label;
  final Animation<double> scan;

  const _ScanFrame({
    required this.image,
    required this.label,
    required this.scan,
  });

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return AspectRatio(
      aspectRatio: 4 / 3,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (image != null)
              Image.file(image!, fit: BoxFit.cover)
            else
              Container(color: cs.surfaceContainerHighest),
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Colors.black.withValues(alpha: 0.05),
                    Colors.black.withValues(alpha: 0.45),
                  ],
                ),
              ),
            ),
            // Scan line.
            AnimatedBuilder(
              animation: scan,
              builder: (context, _) {
                return Align(
                  alignment: Alignment(-1, scan.value * 2 - 1),
                  child: Container(
                    height: 3,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          AppColors.primary.withValues(alpha: 0),
                          AppColors.primary,
                          AppColors.primary.withValues(alpha: 0),
                        ],
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary.withValues(alpha: 0.6),
                          blurRadius: 18,
                          spreadRadius: 1,
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
            // Decorative scan frame (not live model output).
            AnimatedBuilder(
              animation: scan,
              builder: (context, _) {
                final visible = scan.value > 0.55 && scan.value < 0.95;
                return AnimatedOpacity(
                  duration: const Duration(milliseconds: 200),
                  opacity: visible ? 1 : 0,
                  child: const Align(
                    alignment: Alignment(0.25, 0.1),
                    child: _DetectionBox(label: 'scratch  0.82'),
                  ),
                );
              },
            ),
            // Corner markers.
            const Positioned(top: 10, left: 10, child: _CornerMark()),
            Positioned(
                top: 10,
                right: 10,
                child: Transform.flip(
                    flipX: true, child: const _CornerMark())),
            Positioned(
                bottom: 10,
                left: 10,
                child: Transform.flip(
                    flipY: true, child: const _CornerMark())),
            Positioned(
              bottom: 10,
              right: 10,
              child: Transform(
                alignment: Alignment.center,
                transform: Matrix4.rotationZ(pi),
                child: const _CornerMark(),
              ),
            ),
            Positioned(
              left: 12,
              bottom: 12,
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.55),
                  borderRadius: BorderRadius.circular(99),
                ),
                child: Text(
                  'Analyzing $label',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DetectionBox extends StatelessWidget {
  final String label;
  const _DetectionBox({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 110,
      height: 70,
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.warning, width: 2),
        borderRadius: BorderRadius.circular(4),
      ),
      child: Align(
        alignment: Alignment.topLeft,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          color: AppColors.warning,
          child: Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }
}

class _CornerMark extends StatelessWidget {
  const _CornerMark();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 18,
      height: 18,
      decoration: BoxDecoration(
        border: Border(
          left: BorderSide(color: AppColors.primary, width: 2),
          top: BorderSide(color: AppColors.primary, width: 2),
        ),
      ),
    );
  }
}

class _PhaseList extends StatelessWidget {
  final int active;
  final List<_Phase> phases;

  const _PhaseList({required this.active, required this.phases});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: theme.cardTheme.color,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: theme.colorScheme.outline.withValues(alpha: 0.5),
        ),
      ),
      child: Column(
        children: [
          for (int i = 0; i < phases.length; i++) ...[
            if (i > 0) const SizedBox(height: 8),
            _PhaseRow(
              icon: phases[i].icon,
              label: phases[i].label,
              state: i < active
                  ? _PhaseState.done
                  : (i == active ? _PhaseState.running : _PhaseState.pending),
            ),
          ],
        ],
      ),
    );
  }
}

enum _PhaseState { pending, running, done }

class _PhaseRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final _PhaseState state;

  const _PhaseRow({
    required this.icon,
    required this.label,
    required this.state,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Color color;
    Widget leading;
    switch (state) {
      case _PhaseState.done:
        color = AppColors.success;
        leading = const Icon(Icons.check_circle_rounded,
            color: AppColors.success, size: 20);
        break;
      case _PhaseState.running:
        color = AppColors.primary;
        leading = const SizedBox(
          width: 18,
          height: 18,
          child: CircularProgressIndicator(strokeWidth: 2.4),
        );
        break;
      case _PhaseState.pending:
        color = theme.colorScheme.onSurfaceVariant;
        leading =
            Icon(Icons.radio_button_unchecked, color: color, size: 20);
        break;
    }
    return Row(
      children: [
        SizedBox(width: 22, height: 22, child: Center(child: leading)),
        const SizedBox(width: 10),
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: color,
              fontWeight: state == _PhaseState.pending
                  ? FontWeight.w400
                  : FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}
