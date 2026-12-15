import sqlalchemy as sa
from alembic import op

revision = "0008_renewal_notice"
down_revision = "0007_order_payment_id"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("subscriptions", sa.Column("renewal_price_rub", sa.Numeric(12, 2)))
    op.add_column("subscriptions", sa.Column("renewal_notified_at", sa.DateTime(timezone=True)))
    op.create_check_constraint(
        "subscriptions_renewal_price_check", "subscriptions", "renewal_price_rub > 0"
    )


def downgrade() -> None:
    op.drop_constraint("subscriptions_renewal_price_check", "subscriptions", type_="check")
    op.drop_column("subscriptions", "renewal_notified_at")
    op.drop_column("subscriptions", "renewal_price_rub")
