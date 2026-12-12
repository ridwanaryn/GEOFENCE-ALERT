import 'dart:async';
import 'package:geolocator/geolocator.dart';
import '../models/hazard_models.dart';

enum PowerProfile { safeFar, approaching, insideAdjacent }

abstract class LocationProvider {
  Stream<GeoCoordinate> get positionStream;
  Future<void> setPowerProfile(PowerProfile profile);
  void dispose();
}

class RealGpsLocationProvider implements LocationProvider {
  final _controller = StreamController<GeoCoordinate>.broadcast();
  StreamSubscription<Position>? _sub;
  PowerProfile _profile = PowerProfile.safeFar;

  RealGpsLocationProvider() {
    _startStream();
  }

  int _distanceFilterFor(PowerProfile profile) {
    switch (profile) {
      case PowerProfile.safeFar:
        return 1000;
      case PowerProfile.approaching:
        return 200;
      case PowerProfile.insideAdjacent:
        return 30;
    }
  }

  void _startStream() {
    _sub?.cancel();
    _sub = Geolocator.getPositionStream(
      locationSettings: LocationSettings(
        accuracy: _profile == PowerProfile.insideAdjacent ? LocationAccuracy.high : LocationAccuracy.medium,
        distanceFilter: _distanceFilterFor(_profile),
      ),
    ).listen((pos) {
      _controller.add(GeoCoordinate(pos.latitude, pos.longitude));
    });
  }

  @override
  Stream<GeoCoordinate> get positionStream => _controller.stream;

  @override
  Future<void> setPowerProfile(PowerProfile profile) async {
    if (_profile == profile) return;
    _profile = profile;
    _startStream();
  }

  @override
  void dispose() {
    _sub?.cancel();
    _controller.close();
  }
}

class MockGpsLocationProvider implements LocationProvider {
  final _controller = StreamController<GeoCoordinate>.broadcast();
  GeoCoordinate? lastPoint;

  void teleport(double lat, double lng) {
    final pt = GeoCoordinate(lat, lng);
    lastPoint = pt;
    _controller.add(pt);
  }

  @override
  Stream<GeoCoordinate> get positionStream => _controller.stream;

  @override
  Future<void> setPowerProfile(PowerProfile profile) async {}

  @override
  void dispose() {
    _controller.close();
  }
}
