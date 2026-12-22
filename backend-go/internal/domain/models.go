package domain

type RoleCode string

const (
	RoleSuperAdmin       RoleCode = "SUPER_ADMIN"
	RoleAdmin            RoleCode = "ADMIN"
	RoleCatalogManager   RoleCode = "CATALOG_MANAGER"
	RoleOrderOperator    RoleCode = "ORDER_OPERATOR"
	RoleFinanceManager   RoleCode = "FINANCE_MANAGER"
	RoleLogisticsManager RoleCode = "LOGISTICS_MANAGER"
	RoleCustomerSupport  RoleCode = "CUSTOMER_SUPPORT"
	RoleSupplier         RoleCode = "SUPPLIER"
	RoleCourier          RoleCode = "COURIER"
	RoleCustomer         RoleCode = "CUSTOMER"
)

var RolePermissions = map[RoleCode][]string{
	RoleSuperAdmin:       {"suppliers", "catalog", "inventory", "orders", "logistics", "finance", "settings", "audit"},
	RoleAdmin:            {"suppliers", "catalog", "inventory", "orders", "logistics", "finance", "audit"},
	RoleCatalogManager:   {"catalog", "inventory", "suppliers"},
	RoleOrderOperator:    {"orders", "inventory"},
	RoleFinanceManager:   {"finance", "audit"},
	RoleLogisticsManager: {"logistics", "orders"},
	RoleCustomerSupport:  {"orders"},
}

func HasPermission(role RoleCode, perm string) bool {
	perms, ok := RolePermissions[role]
	if !ok {
		return false
	}
	for _, p := range perms {
		if p == perm {
			return true
		}
	}
	return false
}

// AllowedSubOrderTransitions définit la machine à états stricte d'une sous-commande.
var AllowedSubOrderTransitions = map[string][]string{
	"PENDING":                        {"AWAITING_SUPPLIER_CONFIRMATION", "CANCELLED"},
	"AWAITING_SUPPLIER_CONFIRMATION": {"SUPPLIER_CONFIRMED", "SUPPLIER_REJECTED", "CANCELLED"},
	"SUPPLIER_CONFIRMED":             {"PREPARING", "SUPPLIER_REJECTED", "CANCELLED"},
	"SUPPLIER_REJECTED":              {"AWAITING_SUPPLIER_CONFIRMATION", "CANCELLED"},
	"PREPARING":                      {"READY_FOR_PICKUP", "CANCELLED"},
	"READY_FOR_PICKUP":               {"PICKED_UP", "CANCELLED"},
	"PICKED_UP":                      {"IN_TRANSIT", "DELIVERED"},
	"IN_TRANSIT":                     {"DELIVERED", "RETURN_REQUESTED"},
	"DELIVERED":                      {"PAYMENT_PENDING", "PAYMENT_CONFIRMED", "RETURN_REQUESTED", "DISPUTED"},
	"PAYMENT_PENDING":                {"PAYMENT_CONFIRMED", "DISPUTED"},
	"PAYMENT_CONFIRMED":              {"COMPLETED", "DISPUTED"},
	"RETURN_REQUESTED":               {"RETURNED", "DISPUTED"},
	"RETURNED":                       {"REFUNDED"},
}

func CanTransition(fromStatus, toStatus string) bool {
	targets, ok := AllowedSubOrderTransitions[fromStatus]
	if !ok {
		return false
	}
	for _, t := range targets {
		if t == toStatus {
			return true
		}
	}
	return false
}
