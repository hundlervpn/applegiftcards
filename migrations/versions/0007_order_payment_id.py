import sqlalchemy as sa
from alembic import op

revision = "0007_order_payment_id"
down_revision = "0006_registration_codes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("external_payment_id", sa.String(64), nullable=True))
    op.create_unique_constraint("uq_orders_external_payment_id", "orders", ["external_payment_id"])


def downgrade() -> None:
    op.drop_constraint("uq_orders_external_payment_id", "orders", type_="unique")
    op.drop_column("orders", "external_payment_id")
