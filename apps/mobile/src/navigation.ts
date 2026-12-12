export type RootStackParamList = {
  Tabs: undefined;
  Join: undefined;
  Room: { mode?: "create" | "join"; code?: string; gameId?: string };
  Solo: undefined;
  Scan: undefined;
};

export type TabParamList = {
  Home: undefined;
  Games: undefined;
  Friends: undefined;
  Profile: undefined;
};
