import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/favorites_controller.dart';
import '../../../models/car_model.dart';
import '../../../repositories/car_repository.dart';
import '../../widgets/cards/figma_car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/states/empty_view.dart';
import '../../widgets/states/loading_view.dart';

class FavoritesScreen extends StatelessWidget {
  const FavoritesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final fav = Get.find<FavoritesController>();
    final cars = Get.find<CarRepository>();

    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          const BlueHeader(title: 'Saved cars'),
          Expanded(
            child: Obx(() {
              if (auth.firebaseUser.value == null) {
                return const EmptyView(
                  icon: Icons.lock_outline,
                  title: 'Log in to see saved cars',
                );
              }
              if (fav.loading.value && fav.ids.isEmpty) {
                return const LoadingView();
              }
              final ids = List<String>.from(fav.ids);
              if (ids.isEmpty) {
                return EmptyView(
                  icon: Icons.favorite_border,
                  title: 'No saved cars yet',
                  message: 'Tap the heart on a car to save it here.',
                  actionLabel: 'Browse cars',
                  onAction: () => Get.toNamed(AppRoutes.search),
                );
              }
              return FutureBuilder<List<CarModel>>(
                key: ValueKey(ids.join(',')),
                future: cars.getByIds(ids),
                builder: (context, snap) {
                  if (snap.connectionState == ConnectionState.waiting) {
                    return const LoadingView();
                  }
                  final list = snap.data ?? const <CarModel>[];
                  if (list.isEmpty) {
                    return const EmptyView(
                      icon: Icons.favorite_border,
                      title: 'Could not load saved cars',
                      message: 'Pull to refresh or try again later.',
                    );
                  }
                  return RefreshIndicator(
                    color: AppColors.primary,
                    onRefresh: fav.reload,
                    child: ListView.separated(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.all(AppSizes.pagePadding),
                      itemCount: list.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 14),
                      itemBuilder: (context, i) {
                        final car = list[i];
                        return Obx(() {
                          final isFav = fav.isFavorite(car.id);
                          return FigmaCarCard(
                            car: car,
                            favourite: isFav,
                            onFavouriteChanged: (want) async {
                              final now = fav.isFavorite(car.id);
                              if (want == now) return;
                              try {
                                await fav.toggle(car.id);
                              } on AppException catch (e) {
                                AppSnackBar.error(e.message);
                              } catch (e) {
                                AppSnackBar.error(
                                  'Could not update favorite: $e',
                                );
                                await fav.reload();
                              }
                            },
                            onTap: () => Get.toNamed(
                              AppRoutes.carDetail,
                              arguments: car,
                            ),
                          );
                        });
                      },
                    ),
                  );
                },
              );
            }),
          ),
        ],
      ),
    );
  }
}
