import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router/js-tabs'
import { Platform } from 'react-native'
import { tabHeader } from '../../AppHeader'
import { useSession } from '../../session'
import { colors } from '../../theme'

// The icon is filled in on the open tab. A long title can have a shorter label.
const tab = (title, icon, label = title) => ({
  title,
  tabBarLabel: label,
  tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icon : `${icon}-outline`} color={color} size={23} />,
})

export default function TabLayout() {
  const { role } = useSession().user
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        // Browsers cut off the labels at the usual height. Phones add their own space at the bottom.
        tabBarStyle: { borderTopColor: colors.line, backgroundColor: colors.card, ...(Platform.OS === 'web' && { height: 60 }) },
        header: tabHeader,
        sceneStyle: { backgroundColor: colors.page },
      }}
    >
      <Tabs.Screen name="index" options={tab('Home', 'home')} />
      <Tabs.Protected guard={role === 'faculty' || role === 'hod'}>
        <Tabs.Screen name="documents" options={tab('Documents', 'document-text', 'Files')} />
      </Tabs.Protected>
      <Tabs.Protected guard={role !== 'admin'}>
        <Tabs.Screen name="quizzes" options={tab('Quizzes', 'create')} />
      </Tabs.Protected>
      <Tabs.Screen name="syllabus" options={tab('Syllabus', 'library')} />
      <Tabs.Protected guard={role === 'student'}>
        <Tabs.Screen name="progress" options={{ ...tab('Progress', 'bar-chart'), headerTitle: '', headerColor: colors.hero }} />
      </Tabs.Protected>
      <Tabs.Protected guard={role === 'hod'}>
        <Tabs.Screen name="department" options={tab('Department', 'bar-chart', 'Reports')} />
      </Tabs.Protected>
      <Tabs.Protected guard={role === 'admin'}>
        <Tabs.Screen name="people" options={tab('People', 'people')} />
        <Tabs.Screen name="system" options={tab('System', 'settings')} />
      </Tabs.Protected>
      <Tabs.Screen name="account" options={{ ...tab('Profile', 'person'), headerColor: colors.hero }} />
    </Tabs>
  )
}
