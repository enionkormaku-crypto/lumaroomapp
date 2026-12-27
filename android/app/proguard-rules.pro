# Keep Room entities and DAOs intact under R8 minification
-keep class com.lumaroom.data.** { *; }

# Keep Google Play Billing callbacks
-keep class com.android.billingclient.** { *; }
