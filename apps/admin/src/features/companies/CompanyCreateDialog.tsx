import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CompanyPriceListSelect } from "./CompanyPriceListSelect"
import {
  buildCompanyCreate,
  type CompanyFormValues,
  type CompanyStatus,
  companyStatuses,
  companyStatusLabel,
  emptyCompany,
  type FieldErrors,
} from "./companiesForm"

/** "New company" action: creates the global record and opens its detail page. */
export function CompanyCreateDialog() {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<CompanyFormValues>(emptyCompany)
  const [errors, setErrors] = useState<FieldErrors>({})
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  function update<K extends keyof CompanyFormValues>(key: K, value: CompanyFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  const create = useMutation({
    mutationFn: () => rpc.admin.companies.create(buildCompanyCreate(values).input),
    onSuccess: (result) => {
      toast.success(m.company_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.companies.list.key() })
      setOpen(false)
      void navigate({ to: "/companies/$companyId", params: { companyId: result.id } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const found = buildCompanyCreate(values).errors
    setErrors(found)
    if (Object.keys(found).length > 0) return
    create.mutate()
  }

  function reset() {
    setValues(emptyCompany)
    setErrors({})
    create.reset()
  }

  return (
    <>
      <Button variant="secondary" size="small" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        {m.new_company()}
      </Button>
      <FocusModal
        open={open}
        onOpenChange={(next) => {
          if (!next) reset()
          setOpen(next)
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.new_company()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
            <Field label={m.name()} htmlFor="company-name" error={errors.name}>
              <Input
                id="company-name"
                value={values.name}
                maxLength={200}
                autoComplete="off"
                onChange={(event) => update("name", event.currentTarget.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={m.tax_id()} htmlFor="company-tax-id" error={errors.taxId}>
                <Input
                  id="company-tax-id"
                  value={values.taxId}
                  maxLength={32}
                  autoComplete="off"
                  onChange={(event) => update("taxId", event.currentTarget.value)}
                />
              </Field>
              <Field label={m.tax_id_type()} htmlFor="company-tax-type" error={errors.taxIdType}>
                <Input
                  id="company-tax-type"
                  value={values.taxIdType}
                  maxLength={16}
                  autoComplete="off"
                  placeholder={m.e_g_vkn()}
                  onChange={(event) => update("taxIdType", event.currentTarget.value)}
                />
              </Field>
            </div>
            <Field label={m.price_list()} htmlFor="company-price-list">
              <CompanyPriceListSelect
                id="company-price-list"
                value={values.priceListId}
                onValueChange={(value) => update("priceListId", value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={m.payment_terms_days()}
                htmlFor="company-payment-terms"
                error={errors.paymentTermsDays}
              >
                <Input
                  id="company-payment-terms"
                  type="number"
                  min={0}
                  max={3650}
                  value={values.paymentTermsDays}
                  onChange={(event) => update("paymentTermsDays", event.currentTarget.value)}
                />
              </Field>
              <Field label={m.status()} htmlFor="company-status">
                <Select
                  value={values.status}
                  onValueChange={(value) => update("status", value as CompanyStatus)}
                >
                  <SelectTrigger id="company-status" aria-label={m.status()}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {companyStatuses.map((status) => (
                      <SelectItem key={status} value={status}>
                        {companyStatusLabel[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={create.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="button" isLoading={create.isPending} onClick={submit}>
              <Plus aria-hidden />
              {m.create_company()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}
