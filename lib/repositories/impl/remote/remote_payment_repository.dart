import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../payment_repository.dart';

class RemotePaymentRepository implements PaymentRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<PaymentIntentPayload> createIntent(String paymentId) async {
    try {
      final res = await _dio.post(
        ApiEndpoints.paymentCreateIntent(paymentId),
        data: const <String, dynamic>{},
      );
      final root = res.data;
      if (root is! Map) {
        throw AppException('Invalid payment intent response');
      }
      final data = root['data'];
      if (data is! Map) {
        throw AppException('Invalid payment intent response');
      }
      final clientSecret = data['clientSecret']?.toString();
      final publishableKey = data['publishableKey']?.toString();
      if (clientSecret == null ||
          clientSecret.isEmpty ||
          publishableKey == null ||
          publishableKey.isEmpty) {
        throw AppException('Payment intent missing secrets');
      }
      final pi = data['paymentIntentId']?.toString();
      return PaymentIntentPayload(
        clientSecret: clientSecret,
        publishableKey: publishableKey,
        paymentIntentId: pi,
      );
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'payment_intent');
    }
  }

  @override
  Future<void> syncIntentAfterSuccessfulSheet(String paymentId) async {
    try {
      await _dio.post(
        ApiEndpoints.paymentSyncIntent(paymentId),
        data: const <String, dynamic>{},
      );
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'payment_sync');
    }
  }
}
