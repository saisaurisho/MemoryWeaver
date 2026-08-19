import { Navigate, useParams } from "react-router-dom";

// Legacy redirect component - redirects old PersonDetailPage routes to new PeopleProfilePage
function PersonDetailPage() {
  const { id } = useParams();
  // Redirect to the new profile page with the same ID
  return <Navigate to={`/people/${id}`} replace />;
}

export default PersonDetailPage;
