import Material from '../../Material'
import SubjectPicker from '../../SubjectPicker'

export default function DocumentsTab() {
  return <SubjectPicker>{(subject) => <Material key={subject.id} subject={subject} />}</SubjectPicker>
}
