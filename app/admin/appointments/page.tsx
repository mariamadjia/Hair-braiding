import AppointmentManagement from "@/components/AppointmentManagement";
import { AdminRouteFrame } from "../components/AdminFrame";

export default function AdminAppointmentsPage() {
  return <AdminRouteFrame section="bookings"><AppointmentManagement /></AdminRouteFrame>;
}
