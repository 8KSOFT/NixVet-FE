import { render, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => import("@/test-utils/react-i18next-eco"));

const { contas, mutation } = vi.hoisted(() => {
  const contas = [
    {
      id: "a1",
      description: "Conta de luz",
      supplier: "Energia SA",
      category: "utilities",
      amount: 250,
      due_date: "2026-12-10",
      status: "pending",
    },
    {
      id: "a2",
      description: "Aluguel",
      supplier: null,
      category: "rent",
      amount: 4000,
      due_date: "2026-12-05",
      status: "overdue",
    },
    {
      id: "a3",
      description: "Compra de vacinas",
      supplier: "Vet Distribuidora",
      category: "medication_purchase",
      amount: 900,
      due_date: "2026-12-01",
      status: "paid",
    },
  ];

  const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });
  return { contas, mutation };
});

vi.mock("@/hooks/apiHooks/usePayables", () => ({
  usePayablesQuery: () => ({
    data: { items: contas, total: 3, totalPages: 1 },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  usePayablesSummaryQuery: () => ({
    data: { overdue: 0, dueSoon: 0, pendingTotal: 0, paidTotal: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCreatePayableMutation: mutation,
  useUpdatePayableMutation: mutation,
  usePayPayableMutation: mutation,
  useCancelPayableMutation: mutation,
}));

import ContasPagarPage from "./page";

describe("Contas a pagar: lista responsiva (PV-217)", () => {
  it("mostra a tabela só a partir do md e os cards só no mobile", () => {
    const { container } = render(<ContasPagarPage />);

    const tabela = container.querySelector("table")!.closest("div.hidden");
    expect(tabela).not.toBeNull();
    expect(tabela!.className).toContain("md:block");

    const cards = container.querySelector("div.md\\:hidden");
    expect(cards).not.toBeNull();
    expect(cards!.className).toContain("space-y-2");
  });

  it("cria um card por conta, com descrição, fornecedor e valor", () => {
    const { container } = render(<ContasPagarPage />);
    const cards = container.querySelector("div.md\\:hidden") as HTMLElement;

    expect(cards.children).toHaveLength(contas.length);

    const luz = within(cards.children[0] as HTMLElement);
    expect(luz.getByText("Conta de luz")).toBeTruthy();
    expect(luz.getByText("Energia SA")).toBeTruthy();
    expect(luz.getByText(/250/)).toBeTruthy();
  });

  it("conta sem fornecedor mostra travessão no card", () => {
    const { container } = render(<ContasPagarPage />);
    const cards = container.querySelector("div.md\\:hidden") as HTMLElement;
    expect(
      within(cards.children[1] as HTMLElement).getByText("—"),
    ).toBeTruthy();
  });

  it("só as contas em aberto têm o botão de pagar no card; a paga tem o link do lançamento", () => {
    const { container } = render(<ContasPagarPage />);
    const cards = container.querySelector("div.md\\:hidden") as HTMLElement;

    const pagar = "financeiroContasPagar.payButton";
    expect(
      within(cards.children[0] as HTMLElement).getByText(pagar),
    ).toBeTruthy();
    expect(
      within(cards.children[1] as HTMLElement).getByText(pagar),
    ).toBeTruthy();
    expect(
      within(cards.children[2] as HTMLElement).queryByText(pagar),
    ).toBeNull();
    expect(
      within(cards.children[2] as HTMLElement).getByText(
        "financeiroContasPagar.viewEntry",
      ),
    ).toBeTruthy();
  });

  it("a conta vencida destaca o card em vermelho", () => {
    const { container } = render(<ContasPagarPage />);
    const cards = container.querySelector("div.md\\:hidden") as HTMLElement;
    expect((cards.children[1] as HTMLElement).className).toContain(
      "bg-red-50/50",
    );
    expect((cards.children[0] as HTMLElement).className).not.toContain(
      "bg-red-50/50",
    );
  });
});
