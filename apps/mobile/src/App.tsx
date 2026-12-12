import {
  NavigationContainer,
  DarkTheme,
  type LinkingOptions,
} from "@react-navigation/native";
import * as Linking from "expo-linking";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { HomeScreen } from "./screens/HomeScreen";
import { GamesScreen } from "./screens/GamesScreen";
import { FriendsScreen } from "./screens/FriendsScreen";
import { ProfileScreen } from "./screens/ProfileScreen";
import { JoinScreen } from "./screens/JoinScreen";
import { ScanScreen } from "./screens/ScanScreen";
import { RoomScreen } from "./screens/RoomScreen";
import { SoloScreen } from "./screens/SoloScreen";
import type { RootStackParamList, TabParamList } from "./navigation";
import { theme } from "./theme";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: theme.colors.ink,
    card: theme.colors.ink,
    text: theme.colors.text,
    border: theme.colors.line,
    primary: theme.colors.accent,
    notification: theme.colors.coral,
  },
};

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [Linking.createURL("/"), "tessera://"],
  config: {
    screens: {
      Tabs: "",
      Join: "join",
      Scan: "scan",
      Solo: "solo",
      // QR codes and invitation links point at /join/<code>.
      Room: "join/:code",
    },
  },
};

const TAB_ICONS: Record<keyof TabParamList, keyof typeof Ionicons.glyphMap> = {
  Home: "home-outline",
  Games: "game-controller-outline",
  Friends: "people-outline",
  Profile: "person-outline",
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textFaint,
        tabBarStyle: {
          backgroundColor: theme.colors.inkSoft,
          borderTopColor: theme.colors.line,
          height: 62,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Games" component={GamesScreen} />
      <Tab.Screen name="Friends" component={FriendsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer theme={navTheme} linking={linking}>
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: theme.colors.ink },
            headerTintColor: theme.colors.text,
            headerTitleStyle: { fontWeight: "700" },
            contentStyle: { backgroundColor: theme.colors.ink },
          }}
        >
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Join" component={JoinScreen} options={{ title: "Join a room" }} />
          <Stack.Screen name="Scan" component={ScanScreen} options={{ title: "Scan a code" }} />
          <Stack.Screen
            name="Room"
            component={RoomScreen}
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen name="Solo" component={SoloScreen} options={{ title: "Solo trivia" }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
