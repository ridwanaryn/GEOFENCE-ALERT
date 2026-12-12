import 'package:flutter/material.dart';

void main() {
  runApp(const GeofenceAlertApp());
}

/// Root placeholder application (see EXECUTION.md Phase 3-5).
class GeofenceAlertApp extends StatelessWidget {
  const GeofenceAlertApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'GEOFENCE-ALERT',
      debugShowCheckedModeBanner: false,
      home: const Scaffold(
        body: Center(
          child: Text('GEOFENCE-ALERT Mobile Placeholder'),
        ),
      ),
    );
  }
}
