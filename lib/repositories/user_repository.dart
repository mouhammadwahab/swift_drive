import 'dart:io';

import '../models/user_model.dart';

abstract class UserRepository {
  Future<UserModel?> getById(String id);

  /// Used by the JWT-exchange flow to resolve / create the backend user from
  /// the supplied profile fields. May call `POST /api/users/profile` on the
  /// backend impl. Returns the canonical [UserModel] returned by the server.
  Future<UserModel> upsert(UserModel user);

  Future<UserModel> update(UserModel user);

  /// Returns the currently authenticated user from the backend (`GET /api/users/me`).
  /// Falls back to the cached profile or null when offline.
  Future<UserModel?> getMe();

  /// PATCH-style partial update for the EditProfile screen. Backend implements
  /// this as `PUT /api/users/profile` with only the changed fields.
  Future<UserModel> updateBackendProfile(Map<String, dynamic> patch);

  /// Uploads a new profile photo and returns the updated [UserModel] returned
  /// by the backend. Implementations should also update the local cache so
  /// the new URL is visible without an extra fetch.
  Future<UserModel> uploadProfilePicture(File file);
}
