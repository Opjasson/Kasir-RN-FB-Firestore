import { NavigationContainer, NavigationIndependentTree } from "@react-navigation/native";
import Route from "./routes";
import { installFirestoreFetchAdapter } from "./services/firestoreApi";

installFirestoreFetchAdapter();

export default function Index() {
  return (
    <NavigationIndependentTree>
      <NavigationContainer>
        <Route />
      </NavigationContainer>
    </NavigationIndependentTree>
  );
}
